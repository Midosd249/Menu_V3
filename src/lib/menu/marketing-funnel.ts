import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { authMiddleware } from "@/lib/auth/middleware";
import { requirePlatformAdmin } from "@/lib/auth/platform-admin.server";
import { getSql } from "@/lib/db";
import { newId } from "@/lib/utils";
import {
  buildMarketingFunnelSummary,
  MARKETING_FUNNEL_EVENTS,
  MARKETING_FUNNEL_PAGES,
  MARKETING_FUNNEL_SOURCES,
  type MarketingFunnelEventInput,
  type MarketingFunnelSummary,
} from "./marketing-funnel-core";
import type { FnResult } from "./types";

// Server side of the first-party marketing funnel. Recording is public
// (visitors are anonymous by definition) but the payload is closed enums
// plus a random session id that is only ever stored as a SHA-256 hash.
// Best-effort by design: before the migration is applied, or if the
// insert fails, the visitor experience is completely unaffected.

const recordSchema = z.object({
  event: z.enum(MARKETING_FUNNEL_EVENTS),
  page: z.enum(MARKETING_FUNNEL_PAGES),
  source: z.enum(MARKETING_FUNNEL_SOURCES).optional(),
  lang: z.enum(["ar", "en"]).optional(),
  plan: z.enum(["free", "starter", "pro"]).optional(),
  theme: z.enum(["essential", "editorial", "noir", "heritage", "gallery"]).optional(),
  sessionId: z.string().min(8).max(64),
});

async function hashSessionId(sessionId: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(sessionId));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export const recordMarketingFunnelEvent = createServerFn({ method: "POST" })
  .validator(recordSchema)
  .handler(async ({ data }): Promise<FnResult<{ recorded: boolean }>> => {
    try {
      const sql = await getSql();
      const sessionHash = await hashSessionId(data.sessionId);
      // Page/signup views dedupe per session for 30 minutes so reloads and
      // back-navigation do not inflate the top of the funnel. Clicks are
      // counted as they happen; the summary reports distinct sessions too.
      if (data.event === "page_view" || data.event === "signup_view") {
        const recent = await sql`
          select id from marketing_funnel_events
          where session_hash = ${sessionHash}
            and event_type = ${data.event}
            and page = ${data.page}
            and created_at > now() - interval '30 minutes'
          limit 1
        `;
        if (recent[0]) return { ok: true, data: { recorded: false } };
      }
      await sql`
        insert into marketing_funnel_events (
          id, event_type, page, source, lang, plan_code, theme_key, session_hash
        ) values (
          ${newId()}, ${data.event}, ${data.page}, ${data.source ?? null},
          ${data.lang ?? null}, ${data.plan ?? null}, ${data.theme ?? null}, ${sessionHash}
        )
      `;
      return { ok: true, data: { recorded: true } };
    } catch (err) {
      // Includes "table does not exist" before the owner applies the
      // migration: measurement must never break the marketing pages.
      console.error("recordMarketingFunnelEvent failed", err);
      return { ok: false, code: "unavailable", error: "تعذر تسجيل الحدث" };
    }
  });

export const getMarketingFunnelSummary = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator(z.object({ rangeDays: z.union([z.literal(7), z.literal(30), z.literal(90)]) }))
  .handler(async ({ context, data }): Promise<FnResult<MarketingFunnelSummary>> => {
    try {
      await requirePlatformAdmin(context.userId);
    } catch (error) {
      if (error instanceof Error && error.message === "PLATFORM_ADMIN_REQUIRED") {
        return { ok: false, code: "forbidden", error: "هذه الصفحة مخصصة لمالك المنصة" };
      }
      console.error("marketing funnel authorization failed", error);
      return { ok: false, code: "unavailable", error: "تعذر التحقق من صلاحيات مالك المنصة" };
    }
    try {
      const sql = await getSql();
      const rows = await sql<{ event_type: string; source: string | null; sessions: number; events: number }>`
        select
          event_type,
          source,
          count(distinct session_hash)::int as sessions,
          count(*)::int as events
        from marketing_funnel_events
        where created_at > now() - (${data.rangeDays}::int * interval '1 day')
        group by event_type, source
      `;
      return {
        ok: true,
        data: buildMarketingFunnelSummary(
          rows.map((row) => ({
            eventType: String(row.event_type),
            source: row.source == null ? null : String(row.source),
            sessions: Number(row.sessions),
            events: Number(row.events),
          })),
          data.rangeDays,
        ),
      };
    } catch (err) {
      console.error("getMarketingFunnelSummary failed", err);
      return { ok: false, code: "unavailable", error: "تعذر تحميل قياس القمع التسويقي" };
    }
  });

const SESSION_STORAGE_KEY = "menuun.funnel-session";

function funnelSessionId(): string | null {
  try {
    const existing = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (existing) return existing;
    const created = crypto.randomUUID();
    window.sessionStorage.setItem(SESSION_STORAGE_KEY, created);
    return created;
  } catch {
    return null;
  }
}

/**
 * Fire-and-forget client tracker. Never throws, never blocks navigation,
 * and sends only the closed-enum context — no personal data, no cookies,
 * no third-party provider.
 */
export function trackMarketingEvent(input: Omit<MarketingFunnelEventInput, "sessionId">): void {
  if (typeof window === "undefined") return;
  const sessionId = funnelSessionId();
  if (!sessionId) return;
  void recordMarketingFunnelEvent({ data: { ...input, sessionId } }).catch(() => undefined);
}
