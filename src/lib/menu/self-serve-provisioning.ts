import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { authMiddleware } from "@/lib/auth/middleware";
import { getSql } from "@/lib/db";
import { slugify } from "@/lib/utils";
import { getMyStudio } from "@/lib/menu/owner";
import type { FnResult, StudioSnapshot } from "@/lib/menu/types";

export const selfServeWorkspaceSetupSchema = z.object({
  nameAr: z.string().trim().min(2).max(80),
  nameEn: z.string().trim().max(80).optional(),
  businessType: z.enum(["restaurant", "cafe", "bakery", "dessert", "food_truck", "other"]),
  descriptionAr: z.string().trim().max(160).optional(),
  // Optional explicit consent to WhatsApp setup/support follow-up.
  // Unchecked by default in onboarding; absence means no consent.
  whatsappConsent: z.boolean().optional(),
  // Theme chosen before signup (Batch B). Optional and enum-validated here;
  // absence keeps the provisioned default. Applied server-side only.
  themeKey: z.enum(["essential", "editorial", "noir", "heritage", "gallery"]).optional(),
});

export type SelfServeWorkspaceSetup = z.infer<typeof selfServeWorkspaceSetupSchema>;

const PROVISIONING_ERROR: Record<string, { ar: string; en: string }> = {
  CUSTOMER_PHONE_REQUIRED: { ar: "أكمل رقم الجوال السعودي قبل إنشاء مساحة العمل.", en: "Complete your Saudi phone number before creating the workspace." },
  PROVISIONING_USER_NOT_FOUND: { ar: "تعذر العثور على الحساب. سجّل الدخول مرة أخرى.", en: "We couldn't find your account. Sign in again and retry." },
  INVALID_BRAND_NAME: { ar: "أدخل اسم براند صحيحًا.", en: "Enter a valid brand name." },
  INVALID_ENGLISH_BRAND_NAME: { ar: "تحقق من الاسم بالإنجليزية.", en: "Check the English brand name." },
  INVALID_BRAND_DESCRIPTION: { ar: "تحقق من الوصف المختصر.", en: "Check the short description." },
  INVALID_BUSINESS_TYPE: { ar: "اختر نوع النشاط.", en: "Choose a business type." },
};

function errorCode(message: unknown) {
  const code = message instanceof Error ? message.message : String(message ?? "");
  if (code in PROVISIONING_ERROR) return code;
  return "unavailable";
}

export const getSelfServeWorkspaceEligibility = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<FnResult<{ eligible: boolean }>> => {
    try {
      const sql = await getSql();
      const rows = await sql<{ eligible: boolean }>`
        select "phoneNumber" is not null as eligible
        from "user"
        where "id" = ${context.userId}
        limit 1
      `;
      return { ok: true, data: { eligible: Boolean(rows[0]?.eligible) } };
    } catch (err) {
      console.error("getSelfServeWorkspaceEligibility failed", err);
      return { ok: false, code: "unavailable", error: "تعذر التحقق من أهلية الإعداد الذاتي" };
    }
  });

export const provisionCustomerWorkspace = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(selfServeWorkspaceSetupSchema)
  .handler(async ({ context, data }): Promise<FnResult<StudioSnapshot>> => {
    try {
      const sql = await getSql();
      const baseSlug = slugify(data.nameEn || data.nameAr) || `brand-${context.userId.slice(-8).toLowerCase()}`;
      const slug = baseSlug.slice(0, 63);
      const result = await sql<{ tenant_id: string; slug: string }>`
        select * from menu_v3.provision_customer_workspace(
          ${context.userId}, ${slug}, ${data.nameAr}, ${data.nameEn ?? ""},
          ${data.descriptionAr ?? ""}, ${data.businessType}
        )
      `;
      if (!result[0]) return { ok: false, code: "unavailable", error: "PROVISIONING_UNAVAILABLE" };
      // Apply the pre-signup theme choice to the workspace just provisioned
      // for this user. Best-effort like consent: the workspace already
      // exists, so a theme write failure must not fail provisioning (the
      // owner can still change it in Studio > Design).
      if (data.themeKey) {
        try {
          await sql`
            update tenants
            set theme_key = ${data.themeKey}, updated_at = now()
            where id = ${result[0].tenant_id}
          `;
        } catch (themeErr) {
          console.error("provisionCustomerWorkspace theme apply failed", themeErr);
        }
      }
      // Best-effort: consent storage never blocks provisioning. Dynamic
      // import keeps the server-only module out of the client bundle.
      // Seed a clearly-labelled sample menu so the owner can preview,
      // publish and QR in the first minute, then delete/replace it
      // (audit batch 3). Best-effort and idempotent: only an empty
      // workspace is seeded, and a failure (e.g. migration not yet
      // applied) never blocks provisioning.
      try {
        const { seedSampleMenu } = await import("@/lib/menu/sample-menu");
        await seedSampleMenu(sql, result[0].tenant_id);
      } catch (seedErr) {
        console.error("provisionCustomerWorkspace sample menu seed failed", seedErr);
      }
      const { recordWhatsAppConsent } = await import("@/lib/menu/lifecycle-emails.server");
      await recordWhatsAppConsent(context.userId, data.whatsappConsent === true);
      const studio = await getMyStudio({ data: {} });
      if (!studio.ok) return studio;
      if (!("tenant" in studio.data) || !studio.data.tenant) return { ok: false, code: "unavailable", error: "PROVISIONING_UNAVAILABLE" };
      return { ok: true, data: studio.data as StudioSnapshot };
    } catch (err) {
      console.error("provisionCustomerWorkspace failed", err);
      const code = errorCode(err);
      const message = PROVISIONING_ERROR[code]?.ar ?? "تعذر إنشاء مساحة العمل. حاول مرة أخرى.";
      return { ok: false, code: code === "PROVISIONING_USER_NOT_FOUND" ? "not_found" : code === "CUSTOMER_PHONE_REQUIRED" ? "invalid" : "unavailable", error: message };
    }
  });
