// Support session resolution (server only).
// A support session is EXPLICIT: a signed httpOnly cookie set only from the
// platform-admin inbox, carrying grant+tenant+admin user. While the cookie
// is present, tenant resolution must use that grant or fail — it must never
// silently fall back to the admin's own oldest membership (his own tenant).
import { createHmac } from "node:crypto";
import { getCookie, setCookie } from "@tanstack/react-start/server";
import type { Sql } from "../db.ts";
import { decodeSupportSession, encodeSupportSession, type SupportMode } from "./support-core.ts";

export const SUPPORT_COOKIE = "__Host-menuun_support";

function secret(): string | null {
  return process.env.BETTER_AUTH_SECRET?.trim() || null;
}
function sign(data: string): string {
  const key = secret();
  if (!key) throw new Error("support session secret unavailable");
  return createHmac("sha256", key).update(`menuun-support:${data}`).digest("base64url");
}

export function readSupportCookie(): string | null {
  try {
    return getCookie(SUPPORT_COOKIE)?.trim() || null;
  } catch {
    return null; // outside a request (tests/scripts): no support session
  }
}

export function setSupportCookie(grantId: string, tenantId: string, userId: string, expiresAt: Date): void {
  const value = encodeSupportSession(
    { grantId, tenantId, userId, exp: expiresAt.getTime() },
    sign,
  );
  setCookie(SUPPORT_COOKIE, value, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: Math.max(60, Math.floor((expiresAt.getTime() - Date.now()) / 1000)),
  });
}

export function clearSupportCookie(): void {
  try {
    setCookie(SUPPORT_COOKIE, "", { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 0 });
  } catch { /* outside request */ }
}

export type SupportGrantRow = {
  id: string; tenant_id: string; requested_by: string; reason: string;
  message: string; mode: SupportMode; expires_at: string;
  revoked_at: string | null; entered_at: string | null; created_at: string;
};

export function isMissingSupportTable(error: unknown): boolean {
  return (error as { code?: string })?.code === "42P01";
}

export async function isPlatformAdminUser(sql: Sql, userId: string): Promise<boolean> {
  try {
    const rows = await sql<{ is_admin: boolean }>`select menu_v3.is_platform_admin(${userId}) as is_admin`;
    if (rows[0]?.is_admin === true) return true;
  } catch { /* fall through to env config */ }
  const { isPlatformAdminConfigured } = await import("../auth/platform-admin-config.ts");
  const users = await sql<{ email: string }>`select "email" as email from "user" where "id" = ${userId} limit 1`;
  return isPlatformAdminConfigured(userId, users[0]?.email);
}

export type ResolvedSupport = {
  grantId: string; tenantId: string; mode: SupportMode;
  role: "support_view" | "support_edit"; expiresAt: string;
};

/**
 * Resolve the support session for this request, if any.
 * - No cookie: null (normal membership resolution applies).
 * - Cookie present but invalid/expired/revoked/not platform admin/wrong
 *   user: "invalid" — callers MUST fail closed, never fall back.
 */
export async function resolveSupportSession(
  sql: Sql,
  userId: string,
): Promise<ResolvedSupport | null | "invalid"> {
  const raw = readSupportCookie();
  if (!raw) return null;
  if (!secret()) return "invalid";
  const payload = decodeSupportSession(raw, sign);
  if (!payload || payload.userId !== userId) return "invalid";
  let rows: SupportGrantRow[];
  try {
    rows = await sql<SupportGrantRow>`
      select id, tenant_id, requested_by, reason, message, mode,
             expires_at, revoked_at, entered_at, created_at
      from support_grants where id = ${payload.grantId} limit 1`;
  } catch (error) {
    if (isMissingSupportTable(error)) return "invalid";
    throw error;
  }
  const grant = rows[0];
  if (!grant || grant.tenant_id !== payload.tenantId) return "invalid";
  if (grant.revoked_at || new Date(grant.expires_at).getTime() <= Date.now()) return "invalid";
  if (!(await isPlatformAdminUser(sql, userId))) return "invalid";
  return {
    grantId: String(grant.id),
    tenantId: String(grant.tenant_id),
    mode: grant.mode,
    role: grant.mode === "edit" ? "support_edit" : "support_view",
    expiresAt: new Date(grant.expires_at).toISOString(),
  };
}

/** Human-readable audit entry the client owner can read. Best-effort. */
export async function auditSupportAction(
  sql: Sql,
  support: { grantId: string; tenantId: string } | null | undefined,
  actorUserId: string,
  label: string,
): Promise<void> {
  if (!support) return;
  try {
    const { newId } = await import("../utils.ts");
    await sql`
      insert into support_audit (id, grant_id, tenant_id, actor_user_id, label)
      values (${newId()}, ${support.grantId}, ${support.tenantId}, ${actorUserId}, ${label.slice(0, 300)})`;
  } catch (error) {
    if (!isMissingSupportTable(error)) console.error("support audit failed", error);
  }
}
