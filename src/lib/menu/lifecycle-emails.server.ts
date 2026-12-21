// Server-side lifecycle-email runner: candidate query, atomic claim,
// send, and unsubscribe/consent persistence.
//
// Duplicate prevention: each (user_id, kind) pair is claimed with an
// INSERT ... ON CONFLICT DO NOTHING against lifecycle_email_sends BEFORE
// sending, so concurrent or repeated cron runs cannot send the same email
// twice. If the provider send fails, the claim row is deleted so a later
// run can retry.
import { createHmac, timingSafeEqual } from "node:crypto";
// Type-only: db.ts bootstraps PGLite on import, so getSql is loaded
// dynamically inside the functions that need a real connection.
import type { Sql } from "../db.ts";
import { sendMenuunEmail } from "../auth/email.ts";
import {
  buildLifecycleEmail,
  dueLifecycleEmail,
  type LifecycleCandidate,
  type LifecycleEmailContent,
  type LifecycleEmailKind,
} from "./lifecycle-emails.ts";

// Same published support number as the marketing footer.
export const SUPPORT_WHATSAPP_NUMBER = "966549598318";

export function lifecycleAppUrl(): string {
  const configured = process.env.BETTER_AUTH_URL?.trim();
  return (configured || "https://www.menuun.com").replace(/\/+$/, "");
}

function unsubscribeSecret(): string | null {
  const secret =
    process.env.LIFECYCLE_EMAIL_SECRET?.trim() ||
    process.env.CRON_SECRET?.trim() ||
    process.env.BETTER_AUTH_SECRET?.trim();
  return secret && secret.length >= 16 ? secret : null;
}

export function unsubscribeToken(userId: string, secret: string): string {
  return createHmac("sha256", secret).update(`lifecycle-unsubscribe:${userId}`).digest("hex");
}

export function verifyUnsubscribeToken(
  userId: string,
  token: string,
  secret: string | null,
): boolean {
  if (!secret || !userId || !token) return false;
  const expected = Buffer.from(unsubscribeToken(userId, secret), "utf8");
  const provided = Buffer.from(token, "utf8");
  return expected.length === provided.length && timingSafeEqual(expected, provided);
}

type CandidateRow = {
  user_id: string;
  email: string;
  email_verified: boolean;
  owner_name: string;
  banned: boolean;
  is_platform_admin: boolean;
  opted_out: boolean;
  tenant_id: string;
  restaurant_name: string;
  tenant_created_at: string;
  is_published: boolean;
  subscription_status: string | null;
  trial_ends_at: string | null;
  sent_kinds: string[] | null;
};

function toCandidate(row: CandidateRow): LifecycleCandidate {
  return {
    userId: row.user_id,
    email: row.email,
    emailVerified: Boolean(row.email_verified),
    ownerName: row.owner_name ?? "",
    banned: Boolean(row.banned),
    isPlatformAdmin: Boolean(row.is_platform_admin),
    optedOut: Boolean(row.opted_out),
    tenantId: row.tenant_id,
    restaurantName: row.restaurant_name ?? "",
    tenantCreatedAt: new Date(row.tenant_created_at),
    isPublished: Boolean(row.is_published),
    subscriptionStatus: row.subscription_status,
    trialEndsAt: row.trial_ends_at ? new Date(row.trial_ends_at) : null,
    sentKinds: new Set((row.sent_kinds ?? []) as LifecycleEmailKind[]),
  };
}

export type LifecycleRunSummary = {
  examined: number;
  sent: number;
  skippedAlreadyClaimed: number;
  failed: number;
};

export type LifecycleRunDeps = {
  sql: Sql;
  send: (input: LifecycleEmailContent) => Promise<void>;
  now: Date;
  appUrl: string;
  secret: string;
  supportWhatsAppNumber?: string;
  limit?: number;
};

export async function runLifecycleEmailsWithDeps(
  deps: LifecycleRunDeps,
): Promise<LifecycleRunSummary> {
  const { sql, send, now } = deps;
  const limit = deps.limit ?? 200;
  const rows = await sql<CandidateRow>`
    select
      u."id" as user_id,
      u."email" as email,
      coalesce(u."emailVerified", false) as email_verified,
      coalesce(u."name", '') as owner_name,
      coalesce(u."banned", false) as banned,
      menu_v3.is_platform_admin(u."id") as is_platform_admin,
      (u."lifecycleEmailsOptedOutAt" is not null) as opted_out,
      t.id as tenant_id,
      t.name_ar as restaurant_name,
      t.created_at as tenant_created_at,
      t.is_published as is_published,
      ts.status as subscription_status,
      ts.trial_ends_at as trial_ends_at,
      coalesce(
        (select array_agg(s.kind) from lifecycle_email_sends s where s.user_id = u."id"),
        '{}'
      ) as sent_kinds
    from tenants t
    join "user" u on u."id" = t.owner_user_id
    left join tenant_subscriptions ts on ts.tenant_id = t.id
    where coalesce(u."banned", false) = false
      and u."lifecycleEmailsOptedOutAt" is null
      and (
        t.created_at > now() - interval '14 days'
        or (ts.status = 'trialing' and ts.trial_ends_at > now()
            and ts.trial_ends_at <= now() + interval '3 days')
      )
    order by t.created_at asc
    limit ${limit}
  `;

  const summary: LifecycleRunSummary = {
    examined: rows.length,
    sent: 0,
    skippedAlreadyClaimed: 0,
    failed: 0,
  };

  for (const row of rows) {
    const candidate = toCandidate(row);
    const kind = dueLifecycleEmail(candidate, now);
    if (!kind) continue;

    const claimed = await sql<{ id: string }>`
      insert into lifecycle_email_sends (user_id, tenant_id, kind)
      values (${candidate.userId}, ${candidate.tenantId}, ${kind})
      on conflict (user_id, kind) do nothing
      returning id
    `;
    if (!claimed[0]) {
      summary.skippedAlreadyClaimed += 1;
      continue;
    }

    const unsubscribeUrl =
      `${deps.appUrl}/api/lifecycle/unsubscribe` +
      `?u=${encodeURIComponent(candidate.userId)}` +
      `&t=${unsubscribeToken(candidate.userId, deps.secret)}`;
    const content = buildLifecycleEmail(kind, candidate.email, {
      // Arabic-first product; no stored per-user language preference exists.
      lang: "ar",
      ownerName: candidate.ownerName,
      restaurantName: candidate.restaurantName,
      appUrl: deps.appUrl,
      unsubscribeUrl,
      supportWhatsAppNumber: deps.supportWhatsAppNumber ?? SUPPORT_WHATSAPP_NUMBER,
      trialEndsAt: candidate.trialEndsAt,
    });

    try {
      await send(content);
      summary.sent += 1;
    } catch (err) {
      // Release the claim so a later run can retry; never log the address.
      console.error(`lifecycle email send failed (${kind})`, err);
      await sql`
        delete from lifecycle_email_sends
        where user_id = ${candidate.userId} and kind = ${kind}
      `.catch(() => undefined);
      summary.failed += 1;
    }
  }

  return summary;
}

export async function runLifecycleEmails(now = new Date()): Promise<LifecycleRunSummary> {
  const secret = unsubscribeSecret();
  if (!secret) {
    throw new Error(
      "Lifecycle email secret is not configured (set CRON_SECRET or LIFECYCLE_EMAIL_SECRET).",
    );
  }
  const { getSql } = await import("../db.ts");
  const sql = await getSql();
  return runLifecycleEmailsWithDeps({
    sql,
    send: sendMenuunEmail,
    now,
    appUrl: lifecycleAppUrl(),
    secret,
  });
}

export async function unsubscribeFromLifecycleEmails(
  userId: string,
  token: string,
): Promise<boolean> {
  if (!verifyUnsubscribeToken(userId, token, unsubscribeSecret())) return false;
  const { getSql } = await import("../db.ts");
  const sql = await getSql();
  const rows = await sql<{ id: string }>`
    update "user"
    set "lifecycleEmailsOptedOutAt" = coalesce("lifecycleEmailsOptedOutAt", now()),
        "updatedAt" = now()
    where "id" = ${userId}
    returning "id"
  `;
  return Boolean(rows[0]);
}

/**
 * Records explicit WhatsApp follow-up consent from onboarding. Best-effort:
 * consent storage must never block workspace provisioning (for example while
 * the migration is not yet applied). Only ever sets the timestamp; an
 * unchecked box leaves any previous consent untouched.
 */
export async function recordWhatsAppConsent(userId: string, consent: boolean): Promise<void> {
  if (!consent) return;
  try {
    const { getSql } = await import("../db.ts");
    const sql = await getSql();
    await sql`
      update "user"
      set "whatsappConsentAt" = coalesce("whatsappConsentAt", now()),
          "updatedAt" = now()
      where "id" = ${userId}
    `;
  } catch (err) {
    console.error("recordWhatsAppConsent failed", err);
  }
}
