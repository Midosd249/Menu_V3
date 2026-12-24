import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { authMiddleware } from "./middleware";
import { getSql } from "@/lib/db";
import { normalizePhoneDigits } from "@/lib/menu/public-actions";
import type { FnResult } from "@/lib/menu/types";
import { customerRegistrationSchema, GENERIC_REGISTRATION_ERROR } from "./customer-registration-contract";

const phoneSchema = z.string().trim().min(8).max(30);

export const validateCustomerRegistrationContract = createServerFn({ method: "POST" })
  .validator((data: unknown) => {
    const parsed = customerRegistrationSchema.safeParse(data);
    if (!parsed.success) throw new Error("INVALID_REGISTRATION_DATA");
    return parsed.data;
  })
  .handler(async ({ data }): Promise<FnResult<{ phone: string | null }>> => {
    try {
      // Phone deferred to onboarding: absence is valid at signup.
      if (!data.phone?.trim()) return { ok: true, data: { phone: null } };
      const digits = normalizePhoneDigits(data.phone, "SA");
      if (!digits || !digits.startsWith("9665")) return { ok: false, code: "invalid", error: "أدخل رقم جوال سعودي صحيح" };
      return { ok: true, data: { phone: `+${digits}` } };
    } catch (err) {
      console.error("validateCustomerRegistrationContract failed", err);
      return { ok: false, code: "unavailable", error: GENERIC_REGISTRATION_ERROR.ar };
    }
  });

export const saveCustomerRegistrationPhone = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ phone: phoneSchema }))
  .handler(async ({ context, data }): Promise<FnResult<{ phone: string }>> => {
    try {
      const digits = normalizePhoneDigits(data.phone, "SA");
      if (!digits || !digits.startsWith("9665")) return { ok: false, code: "invalid", error: "أدخل رقم جوال سعودي صحيح" };
      const phone = `+${digits}`;
      const sql = await getSql();
      const existing = await sql`select "id" from "user" where "phoneNumber" = ${phone} and "id" <> ${context.userId} limit 1`;
      if (existing[0]) return { ok: false, code: "conflict", error: "رقم الجوال مستخدم بالفعل. / Phone number is already in use." };

      const userRows = await sql<{ phone_number: string | null; email: string; self_serve_eligible_at: string | null }>`
        select "phoneNumber" as phone_number, "email" as email, "selfServeEligibleAt" as self_serve_eligible_at
        from "user"
        where "id" = ${context.userId}
        limit 1
      `;
      const userRow = userRows[0];
      if (!userRow) return { ok: false, code: "not_found", error: GENERIC_REGISTRATION_ERROR.ar };
      if (userRow.phone_number != null) {
        return { ok: false, code: "unavailable", error: GENERIC_REGISTRATION_ERROR.ar };
      }

      // The phone is now collected in onboarding (audit batch 3), possibly
      // days after signup once email verification completes, so the old
      // one-hour registration window no longer fits. The structural
      // guards that matter are kept and mirror the provisioning function:
      // no existing workspace membership, and legacy lead accounts stay on
      // their protected approval lifecycle and cannot self-serve here.
      const blockers = await sql<{ memberships: number; leads: number }>`
        select
          (select count(*)::int from tenant_members
             where user_id = ${context.userId} and is_active = true) as memberships,
          (select count(*)::int from leads
             where account_user_id = ${context.userId}
                or (contact_email is not null
                    and lower(trim(contact_email)) = lower(trim(${userRow.email})))) as leads
      `;
      if ((blockers[0]?.memberships ?? 0) > 0 || (blockers[0]?.leads ?? 0) > 0) {
        return { ok: false, code: "unavailable", error: GENERIC_REGISTRATION_ERROR.ar };
      }

      await sql`
        update "user"
        set
          "phoneNumber" = ${phone},
          "phoneNumberVerified" = false,
          "selfServeEligibleAt" = coalesce("selfServeEligibleAt", now()),
          "updatedAt" = now()
        where "id" = ${context.userId}
      `;
      return { ok: true, data: { phone } };
    } catch (err) {
      console.error("saveCustomerRegistrationPhone failed", err);
      return { ok: false, code: "unavailable", error: GENERIC_REGISTRATION_ERROR.ar };
    }
  });
