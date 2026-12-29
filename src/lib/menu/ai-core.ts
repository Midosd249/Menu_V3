import { createHash } from "node:crypto";
import { z } from "zod";
import { getSql } from "@/lib/db";
import { callStructuredProvider, AI_PROVIDER_DEFAULTS } from "@/lib/menu/ai-providers";
import {
  aiMonthlyCreditLimit,
  aiOperationCredits,
  aiQuotaExhaustedMessage,
  normalizeAiPlanCode,
  type AiPlanCode,
} from "@/lib/menu/ai-guardrails";
import { getSubscription } from "@/lib/menu/subscriptions";

export const AI_PROMPT_VERSION = "menu-v3-r1-2026-09-11";
export const AI_DEFAULT_PROVIDER = "auto";
export const AI_DEFAULT_MODEL = AI_PROVIDER_DEFAULTS.mercury;
export const AI_DEFAULT_RATE_LIMIT_PER_MINUTE = 20;
export const AI_DEFAULT_GUEST_ASSISTANT_DAILY_LIMIT = 500;
export const AI_DEFAULT_GUEST_ASSISTANT_IP_RATE_LIMIT_PER_MINUTE = 60;
export const AI_MAX_PROMPT_CHARS = 12_000;
export const AI_TIMEOUT_MS = 60_000;

type Sql = Awaited<ReturnType<typeof getSql>>;
type JsonSchema = Record<string, unknown>;

type AiFailure = {
  ok: false;
  code: "ai_not_configured" | "ai_unavailable" | "ai_invalid" | "ai_rate_limited" | "ai_provider_unavailable" | "ai_quota_exhausted";
  error: string;
};

type GenerateStructuredAiInput<T extends z.ZodTypeAny> = {
  sql: Sql;
  tenantId: string;
  userId: string;
  operation: string;
  prompt: string;
  responseFormat: JsonSchema;
  responseSchema: T;
  maxTokens: number;
  temperature?: number;
  systemPrompt: string;
};

function getRateLimit() {
  const configured = Number(process.env.AI_REQUESTS_PER_MINUTE ?? AI_DEFAULT_RATE_LIMIT_PER_MINUTE);
  if (!Number.isFinite(configured)) return AI_DEFAULT_RATE_LIMIT_PER_MINUTE;
  return Math.max(1, Math.min(120, Math.floor(configured)));
}

function getGuestAssistantIpRateLimit() {
  const configured = Number(
    process.env.AI_GUEST_ASSISTANT_REQUESTS_PER_IP_PER_MINUTE ?? AI_DEFAULT_GUEST_ASSISTANT_IP_RATE_LIMIT_PER_MINUTE,
  );
  if (!Number.isFinite(configured)) return AI_DEFAULT_GUEST_ASSISTANT_IP_RATE_LIMIT_PER_MINUTE;
  return Math.max(1, Math.min(300, Math.floor(configured)));
}

function getGuestAssistantDailyLimit() {
  const configured = Number(
    process.env.AI_GUEST_ASSISTANT_REQUESTS_PER_TENANT_PER_DAY ?? AI_DEFAULT_GUEST_ASSISTANT_DAILY_LIMIT,
  );
  if (!Number.isFinite(configured)) return AI_DEFAULT_GUEST_ASSISTANT_DAILY_LIMIT;
  return Math.max(1, Math.min(10_000, Math.floor(configured)));
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Demo/showcase tenants carry non-UUID ids (e.g. "demo-nafas"); DB rate-limit
 * and ledger tables key on uuid, so those tenants use an in-memory minute
 * limiter and skip quota/ledger instead of failing before any provider. */
const memoryRate = new Map<string, { window: number; count: number }>();
function consumeMemoryRateLimit(key: string, limit: number) {
  const window = Math.floor(Date.now() / 60_000);
  const cur = memoryRate.get(key);
  if (!cur || cur.window !== window) { memoryRate.set(key, { window, count: 1 }); return true; }
  cur.count += 1;
  return cur.count <= limit;
}

async function consumeMinuteRateLimit(sql: Sql, tenantId: string, userId: string, limit: number) {
  const windowStart = new Date(Math.floor(Date.now() / 60_000) * 60_000);
  const rows = await sql<{ request_count: number }>`
    insert into ai_request_rate_limits (tenant_id, user_id, window_start, request_count)
    values (${tenantId}, ${userId}, ${windowStart}, 1)
    on conflict (tenant_id, user_id, window_start)
    do update set request_count = ai_request_rate_limits.request_count + 1, updated_at = now()
    returning request_count
  `;
  return Number(rows[0]?.request_count ?? 0) <= limit;
}

async function consumeRateLimit(
  sql: Sql,
  tenantId: string,
  userId: string,
  operation: string,
  ipKey?: string,
) {
  if (!UUID_RE.test(tenantId)) {
    if (!consumeMemoryRateLimit(`${tenantId}:${userId}`, getRateLimit())) return false;
    if (operation === "guest.menu_assistant" && ipKey?.trim()) {
      const ipHash = createHash("sha256").update(ipKey.trim()).digest("hex");
      if (!consumeMemoryRateLimit(`${tenantId}:guest-ip:${ipHash}`, getGuestAssistantIpRateLimit())) return false;
    }
    return true;
  }
  if (!(await consumeMinuteRateLimit(sql, tenantId, userId, getRateLimit()))) return false;

  if (operation !== "guest.menu_assistant") return true;
  const normalizedIpKey = ipKey?.trim() ? createHash("sha256").update(ipKey.trim()).digest("hex") : undefined;
  if (normalizedIpKey && !(await consumeMinuteRateLimit(sql, tenantId, `guest-ip:${normalizedIpKey}`, getGuestAssistantIpRateLimit()))) return false;

  const dailyLimit = getGuestAssistantDailyLimit();
  const dailyWindowStart = new Date();
  dailyWindowStart.setUTCHours(0, 0, 0, 0);
  const dailyRows = await sql<{ request_count: number }>`
    insert into ai_guest_assistant_daily_limits (tenant_id, window_start, request_count)
    values (${tenantId}, ${dailyWindowStart}, 1)
    on conflict (tenant_id, window_start)
    do update
      set request_count = ai_guest_assistant_daily_limits.request_count + 1,
          updated_at = now()
      where ai_guest_assistant_daily_limits.request_count < ${dailyLimit}
    returning request_count
  `;
  return Number(dailyRows[0]?.request_count ?? dailyLimit + 1) <= dailyLimit;
}


/* ------------------------------------------------------------------ */
/* Plan quota + usage ledger                                           */
/*                                                                     */
/* Monthly credits per plan live in ai-guardrails.ts (generous, env-   */
/* overridable). The ledger tables come from migration                 */
/* 20261030090000_ai_usage_ledger.sql, which is applied manually by    */
/* the owner. Until it is applied every ledger read/write degrades     */
/* silently: AI keeps working exactly as before, quota is unenforced,  */
/* and nothing breaks. No prompt/response content is ever stored.      */
/* ------------------------------------------------------------------ */

export type AiQuotaAuthorization = {
  planCode: AiPlanCode;
  limit: number;
  credits: number;
  /** Credits used this month after this authorization, when known. */
  creditsUsed: number | null;
  /** False when the ledger is unavailable (pre-migration) and quota was not enforced. */
  enforced: boolean;
};

function monthStartUtc(now = new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

async function resolveTenantPlanCode(sql: Sql, tenantId: string): Promise<AiPlanCode> {
  try {
    const subscription = await getSubscription(sql, tenantId);
    return normalizeAiPlanCode(subscription?.code);
  } catch {
    return "free";
  }
}

export type AiQuotaExhausted = {
  exhausted: true;
  planCode: AiPlanCode;
  limit: number;
  credits: number;
};

/**
 * Atomically consume this operation's credits from the tenant's monthly
 * allowance. Returns an exhausted marker when the allowance is spent.
 * Ledger unavailability (migration not applied yet) allows the call
 * unenforced.
 */
export async function authorizeAiUse(
  sql: Sql,
  args: { tenantId: string; operation: string },
): Promise<AiQuotaAuthorization | AiQuotaExhausted> {
  if (!UUID_RE.test(args.tenantId)) {
    return { planCode: "free", limit: aiMonthlyCreditLimit("free", process.env), credits: aiOperationCredits(args.operation), creditsUsed: null, enforced: false };
  }
  const planCode = await resolveTenantPlanCode(sql, args.tenantId);
  const limit = aiMonthlyCreditLimit(planCode, process.env);
  const credits = aiOperationCredits(args.operation);
  if (!Number.isFinite(limit)) {
    return { planCode, limit, credits, creditsUsed: null, enforced: false };
  }
  try {
    const rows = await sql<{ credits_used: number }>`
      insert into ai_usage_monthly (tenant_id, period_start, plan_code, credits_used, request_count)
      values (${args.tenantId}, ${monthStartUtc()}, ${planCode}, ${credits}, 1)
      on conflict (tenant_id, period_start)
      do update set
        credits_used = ai_usage_monthly.credits_used + ${credits},
        request_count = ai_usage_monthly.request_count + 1,
        plan_code = ${planCode},
        updated_at = now()
      where ai_usage_monthly.credits_used + ${credits} <= ${limit}
      returning credits_used
    `;
    if (!rows[0]) return { exhausted: true, planCode, limit, credits };
    return { planCode, limit, credits, creditsUsed: Number(rows[0].credits_used), enforced: true };
  } catch (error) {
    console.warn("AI usage ledger unavailable; quota not enforced", {
      operation: args.operation,
      error: error instanceof Error ? error.message : "unknown",
    });
    return { planCode, limit, credits, creditsUsed: null, enforced: false };
  }
}

/** Give credits back when every provider failed, so outages are free. */
export async function refundAiCredits(
  sql: Sql,
  args: { tenantId: string; authorization: AiQuotaAuthorization },
) {
  if (!args.authorization.enforced) return;
  try {
    await sql`
      update ai_usage_monthly
      set credits_used = greatest(0, credits_used - ${args.authorization.credits}),
          updated_at = now()
      where tenant_id = ${args.tenantId} and period_start = ${monthStartUtc()}
    `;
  } catch {
    // Silent: a missed refund only ever costs the tenant a few credits.
  }
}

export type AiUsageEvent = {
  tenantId: string;
  userId: string;
  operation: string;
  planCode: string;
  credits: number;
  status: "success" | "provider_failure" | "invalid_output" | "quota_exhausted" | "rate_limited";
  provider?: string | null;
  model?: string | null;
  promptChars?: number;
  outputChars?: number;
  latencyMs?: number;
};

/** Append-only usage/cost-attribution log. Silent before the migration. */
export async function recordAiUsage(sql: Sql, event: AiUsageEvent) {
  if (!UUID_RE.test(event.tenantId)) return;
  try {
    await sql`
      insert into ai_usage_events (
        tenant_id, user_id, operation, plan_code, credits, status,
        provider, model, prompt_chars, output_chars, latency_ms, prompt_version
      ) values (
        ${event.tenantId}, ${event.userId}, ${event.operation}, ${event.planCode},
        ${event.credits}, ${event.status}, ${event.provider ?? null}, ${event.model ?? null},
        ${event.promptChars ?? 0}, ${event.outputChars ?? 0}, ${event.latencyMs ?? 0},
        ${AI_PROMPT_VERSION}
      )
    `;
  } catch {
    // Silent degradation until the ledger migration is applied.
  }
}

export async function generateStructuredAi<T extends z.ZodTypeAny>(args: GenerateStructuredAiInput<T> & { rateLimitIp?: string }): Promise<{ ok: true; data: z.output<T>; quota?: AiQuotaAuthorization } | AiFailure> {
  const startedAt = Date.now();
  try {
    if (!(await consumeRateLimit(args.sql, args.tenantId, args.userId, args.operation, args.rateLimitIp))) {
      return { ok: false, code: "ai_rate_limited", error: "تم تجاوز حد استخدام مساعد الذكاء الاصطناعي مؤقتاً. حاول لاحقاً." };
    }

    const authorization = await authorizeAiUse(args.sql, { tenantId: args.tenantId, operation: args.operation });
    if ("exhausted" in authorization) {
      await recordAiUsage(args.sql, {
        tenantId: args.tenantId, userId: args.userId, operation: args.operation,
        planCode: authorization.planCode, credits: 0, status: "quota_exhausted",
        promptChars: args.prompt.length, latencyMs: Date.now() - startedAt,
      });
      return { ok: false, code: "ai_quota_exhausted", error: aiQuotaExhaustedMessage(authorization.planCode, authorization.limit) };
    }

    const result = await callStructuredProvider({
      prompt: args.prompt.slice(0, AI_MAX_PROMPT_CHARS),
      responseFormat: args.responseFormat,
      maxTokens: args.maxTokens,
      temperature: args.temperature ?? 0.3,
      systemPrompt: args.systemPrompt,
      operation: args.operation,
      validateContent: (content) => {
        try {
          const parsed = JSON.parse(content) as unknown;
          return args.responseSchema.safeParse(parsed).success;
        } catch {
          return false;
        }
      },
    });

    if (!result.ok) {
      await refundAiCredits(args.sql, { tenantId: args.tenantId, authorization });
      await recordAiUsage(args.sql, {
        tenantId: args.tenantId, userId: args.userId, operation: args.operation,
        planCode: authorization.planCode, credits: 0, status: "provider_failure",
        provider: result.provider, model: result.model,
        promptChars: args.prompt.length, latencyMs: Date.now() - startedAt,
      });
      return result;
    }

    const parsed = (() => {
      try {
        return JSON.parse(result.content) as unknown;
      } catch {
        return null;
      }
    })();

    if (parsed === null) {
      console.warn("AI structured output was not JSON", {
        operation: args.operation,
        provider: result.provider,
        model: result.model,
        promptVersion: AI_PROMPT_VERSION,
      });
      await refundAiCredits(args.sql, { tenantId: args.tenantId, authorization });
      await recordAiUsage(args.sql, {
        tenantId: args.tenantId, userId: args.userId, operation: args.operation,
        planCode: authorization.planCode, credits: 0, status: "invalid_output",
        provider: result.provider, model: result.model,
        promptChars: args.prompt.length, outputChars: result.content.length,
        latencyMs: Date.now() - startedAt,
      });
      return { ok: false, code: "ai_invalid", error: "نتيجة مساعد الذكاء الاصطناعي ليست JSON صالحة" };
    }

    const validated = args.responseSchema.safeParse(parsed);
    if (!validated.success) {
      console.warn("AI structured output validation failed", {
        operation: args.operation,
        provider: result.provider,
        model: result.model,
        promptVersion: AI_PROMPT_VERSION,
      });
      await refundAiCredits(args.sql, { tenantId: args.tenantId, authorization });
      await recordAiUsage(args.sql, {
        tenantId: args.tenantId, userId: args.userId, operation: args.operation,
        planCode: authorization.planCode, credits: 0, status: "invalid_output",
        provider: result.provider, model: result.model,
        promptChars: args.prompt.length, outputChars: result.content.length,
        latencyMs: Date.now() - startedAt,
      });
      return { ok: false, code: "ai_invalid", error: "نتيجة مساعد الذكاء الاصطناعي غير صالحة" };
    }

    console.info("AI request completed", {
      operation: args.operation,
      provider: result.provider,
      model: result.model,
      promptVersion: AI_PROMPT_VERSION,
    });
    await recordAiUsage(args.sql, {
      tenantId: args.tenantId, userId: args.userId, operation: args.operation,
      planCode: authorization.planCode, credits: authorization.credits, status: "success",
      provider: result.provider, model: result.model,
      promptChars: args.prompt.length, outputChars: result.content.length,
      latencyMs: Date.now() - startedAt,
    });
    return { ok: true, data: validated.data, quota: authorization };
  } catch (error) {
    console.error("AI request failed", {
      operation: args.operation,
      promptVersion: AI_PROMPT_VERSION,
      error: error instanceof Error ? error.message : "unknown",
    });
    return { ok: false, code: "ai_unavailable", error: "تعذر تشغيل مساعد الذكاء الاصطناعي" };
  }
}
