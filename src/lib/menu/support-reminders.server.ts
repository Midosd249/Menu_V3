// Expiry reminders for support grants (batch C): grants expiring within
// 26 hours (daily cron — Hobby plan allows daily crons only) get one reminder to the owner (extend in one tap from Studio)
// and to platform admins. Claim-first via reminded_at so cron retries
// never double-send. Missing table = silent no-op.
import { getSql } from "../db.ts";

export async function runSupportExpiryReminders(): Promise<{ reminded: number }> {
  const sql = await getSql();
  let rows: Array<Record<string, unknown>>;
  try {
    rows = await sql<Record<string, unknown>>`
      update support_grants g set reminded_at = now()
      from tenants t
      where t.id = g.tenant_id
        and g.revoked_at is null
        and g.reminded_at is null
        and g.expires_at > now()
        and g.expires_at <= now() + interval '26 hours'
      returning g.id, g.tenant_id, g.expires_at, t.name_ar as restaurant_name`;
  } catch (error) {
    if ((error as { code?: string })?.code === "42P01") return { reminded: 0 };
    throw error;
  }
  const { sendSupportPush } = await import("./push.server.ts");
  for (const row of rows) {
    const name = String(row.restaurant_name ?? "مطعم");
    await sendSupportPush({
      audience: "tenant_owners", tenantId: String(row.tenant_id),
      title: "تصريح مساعدة Menuun ينتهي قريباً",
      body: "يمكنك تمديده بضغطة من الاستوديو إن احتجت وقتاً إضافياً",
      url: "/studio", tag: `menuun-support-expiry-${String(row.id)}`,
    }).catch(() => undefined);
    await sendSupportPush({
      audience: "platform_admins",
      title: "تصريح دعم ينتهي قريباً", body: name,
      url: "/admin/support", tag: `menuun-support-expiry-admin-${String(row.id)}`,
    }).catch(() => undefined);
  }
  return { reminded: rows.length };
}
