// Web Push server functions for the Studio bell panel (batch D).
// Endpoints are secret capabilities: accepted on subscribe/unsubscribe/
// test, never returned to any client.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { authMiddleware } from "@/lib/auth/middleware";
import type { FnResult } from "./types";
import { validatePushSubscription } from "./push-core";
import {
  getPushServerStatus,
  hasTenantPushAccess,
  removePushSubscription,
  savePushSubscription,
  sendTestPush,
  type PushServerStatus,
} from "./push.server";

const tenantSchema = z.object({ tenantId: z.string().min(1).max(100) });
const endpointSchema = z.string().min(1).max(2048);

export const getPushStatus = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator(tenantSchema)
  .handler(async ({ context, data }): Promise<FnResult<PushServerStatus>> => {
    try {
      const { getSql } = await import("@/lib/db");
      const sql = await getSql();
      if (!(await hasTenantPushAccess(sql, data.tenantId, context.userId))) {
        return { ok: false, code: "forbidden", error: "لا تملك صلاحية هذا النشاط" };
      }
      return { ok: true, data: await getPushServerStatus() };
    } catch {
      // Degrade, never break Studio: panel shows «غير مفعّل على الخادم بعد».
      return { ok: true, data: { ready: false, publicKey: null } };
    }
  });

export const subscribePush = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(
    tenantSchema.extend({
      endpoint: endpointSchema,
      keys: z.object({
        p256dh: z.string().min(1).max(200),
        auth: z.string().min(1).max(100),
      }),
      platform: z.string().max(200).optional(),
    }),
  )
  .handler(async ({ context, data }): Promise<FnResult<{ subscribed: true }>> => {
    const subscription = validatePushSubscription(data);
    if (!subscription) {
      return { ok: false, code: "invalid", error: "اشتراك تنبيهات غير صالح" };
    }
    const result = await savePushSubscription({
      tenantId: data.tenantId,
      userId: context.userId,
      subscription,
      platform: data.platform?.slice(0, 200) ?? null,
    });
    if (!result.ok) {
      return result.code === "forbidden"
        ? { ok: false, code: "forbidden", error: "لا تملك صلاحية هذا النشاط" }
        : { ok: false, code: "unavailable", error: "تنبيهات الجهاز غير مفعّلة على الخادم بعد" };
    }
    return { ok: true, data: { subscribed: true } };
  });

export const unsubscribePush = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(tenantSchema.extend({ endpoint: endpointSchema }))
  .handler(async ({ context, data }): Promise<FnResult<{ subscribed: false }>> => {
    await removePushSubscription({
      tenantId: data.tenantId,
      userId: context.userId,
      endpoint: data.endpoint,
    });
    return { ok: true, data: { subscribed: false } };
  });

export const testPush = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(tenantSchema.extend({ endpoint: endpointSchema }))
  .handler(async ({ context, data }): Promise<FnResult<{ sent: true }>> => {
    const result = await sendTestPush({
      tenantId: data.tenantId,
      userId: context.userId,
      endpoint: data.endpoint,
    });
    if (result.ok) return { ok: true, data: { sent: true } };
    const errors = {
      forbidden: "لا تملك صلاحية هذا النشاط",
      unavailable: "تعذر إرسال التنبيه التجريبي الآن",
      rate_limited: "انتظر قليلاً قبل إرسال تنبيه تجريبي آخر",
      not_subscribed: "هذا الجهاز غير مشترك في التنبيهات",
    } as const;
    const codes = {
      forbidden: "forbidden",
      unavailable: "unavailable",
      rate_limited: "unavailable",
      not_subscribed: "not_found",
    } as const;
    return { ok: false, code: codes[result.code], error: errors[result.code] };
  });
