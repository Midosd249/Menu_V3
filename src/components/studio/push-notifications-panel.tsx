import { useCallback, useEffect, useState } from "react";
import { getPushStatus, subscribePush, testPush, unsubscribePush } from "@/lib/menu/push";
import {
  currentPushSubscription,
  detectPushEnvironment,
  serializeSubscription,
  subscribeThisDevice,
  unsubscribeThisDevice,
  type PushEnvironment,
} from "@/lib/menu/push-client";
import { pushUiState } from "@/lib/menu/push-core";

/**
 * Bell-panel Web Push controls (batch D) with explicit states:
 * unsupported / iPhone-not-installed (install guidance) / denied
 * (settings guidance) / server not configured yet / enabled (test +
 * turn off) / ready to enable. Degrades to a quiet note — never an
 * error that blocks Studio — when the server side is not activated.
 */
export function PushNotificationsPanel({
  tenantId,
  lang,
}: {
  tenantId: string;
  lang: "ar" | "en";
}) {
  const ar = lang === "ar";
  const [env, setEnv] = useState<PushEnvironment | null>(null);
  const [serverReady, setServerReady] = useState(false);
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const environment = detectPushEnvironment();
    setEnv(environment);
    let ready = false;
    try {
      const status = await getPushStatus({ data: { tenantId } });
      if (status.ok) {
        ready = status.data.ready;
        setServerReady(ready);
        setPublicKey(status.data.publicKey);
      } else {
        setServerReady(false);
      }
    } catch {
      setServerReady(false);
    }
    try {
      const existing = await currentPushSubscription();
      setSubscribed(Boolean(existing));
      // Silent repair: permission already granted and a subscription
      // exists (e.g. after pushsubscriptionchange, or switching tenant)
      // — re-register it for this tenant without bothering the owner.
      if (existing && ready && environment.permission === "granted") {
        const serialized = serializeSubscription(existing);
        if (serialized) {
          await subscribePush({
            data: { tenantId, ...serialized, platform: navigator.userAgent.slice(0, 200) },
          }).catch(() => undefined);
        }
      }
    } catch {
      setSubscribed(false);
    }
  }, [tenantId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  if (!env) return null;
  const state = pushUiState({
    supported: env.supported,
    isIos: env.isIos,
    isStandalone: env.isStandalone,
    permission: env.permission,
    serverReady,
    subscribed,
  });

  async function enable() {
    if (!publicKey) return;
    setBusy(true);
    setMessage(null);
    try {
      const serialized = await subscribeThisDevice(publicKey);
      const result = await subscribePush({
        data: { tenantId, ...serialized, platform: navigator.userAgent.slice(0, 200) },
      });
      if (!result.ok) {
        // Roll back the browser subscription so device and server agree.
        await unsubscribeThisDevice().catch(() => null);
        setMessage(result.error);
      } else {
        setMessage(ar ? "تم تفعيل تنبيهات الطلبات على هذا الجهاز." : "Order notifications are on for this device.");
      }
    } catch (error) {
      setMessage(
        error instanceof Error && error.message === "permission-denied"
          ? ar
            ? "تم رفض إذن التنبيهات. فعّله من إعدادات المتصفح لهذا الموقع ثم حاول مجدداً."
            : "Notification permission was denied. Allow it in your browser site settings, then try again."
          : ar
            ? "تعذر تفعيل التنبيهات على هذا الجهاز."
            : "Could not enable notifications on this device.",
      );
    } finally {
      setBusy(false);
      void refresh();
    }
  }

  async function disable() {
    setBusy(true);
    setMessage(null);
    try {
      const endpoint = await unsubscribeThisDevice();
      if (endpoint) {
        await unsubscribePush({ data: { tenantId, endpoint } }).catch(() => undefined);
      }
      setMessage(ar ? "تم إيقاف تنبيهات الطلبات على هذا الجهاز." : "Order notifications are off for this device.");
    } finally {
      setBusy(false);
      void refresh();
    }
  }

  async function sendTest() {
    setBusy(true);
    setMessage(null);
    try {
      const existing = await currentPushSubscription();
      if (!existing) {
        setMessage(ar ? "هذا الجهاز غير مشترك في التنبيهات." : "This device is not subscribed.");
        return;
      }
      const result = await testPush({ data: { tenantId, endpoint: existing.endpoint } });
      setMessage(
        result.ok
          ? ar
            ? "أُرسل تنبيه تجريبي إلى هذا الجهاز."
            : "A test notification was sent to this device."
          : result.error,
      );
    } catch {
      setMessage(ar ? "تعذر إرسال التنبيه التجريبي الآن." : "Could not send a test notification now.");
    } finally {
      setBusy(false);
    }
  }

  const note = (text: string) => (
    <p className="text-xs leading-5 text-muted">{text}</p>
  );

  return (
    <div className="grid gap-2 rounded-xl border border-line p-3" data-push-panel data-push-state={state}>
      <p className="text-xs font-semibold text-ink">
        {ar ? "تنبيهات الطلبات على هذا الجهاز" : "Order notifications on this device"}
      </p>
      {state === "ios-install"
        ? note(
            ar
              ? "على آيفون: اضغط «مشاركة» ثم «إضافة إلى الشاشة الرئيسية»، وافتح Menuun من الأيقونة الجديدة، ثم فعّل التنبيهات من هنا. بدون التثبيت لا يستطيع آيفون استقبال تنبيهات الطلبات."
              : "On iPhone: tap Share, then “Add to Home Screen”, open Menuun from the new icon, then enable notifications here. Without installing, iPhone cannot receive order notifications.",
          )
        : null}
      {state === "unsupported"
        ? note(
            ar
              ? "هذا المتصفح لا يدعم تنبيهات الجهاز. جرّب متصفحاً حديثاً أو ثبّت Menuun على الشاشة الرئيسية."
              : "This browser does not support device notifications. Try a modern browser or install Menuun to your home screen.",
          )
        : null}
      {state === "denied"
        ? note(
            ar
              ? "إذن التنبيهات مرفوض لهذا الموقع. فعّله من إعدادات المتصفح (إعدادات الموقع ← التنبيهات ← سماح) ثم أعد فتح هذه اللوحة."
              : "Notifications are blocked for this site. Allow them in your browser site settings, then reopen this panel.",
          )
        : null}
      {state === "server-unconfigured"
        ? note(
            ar
              ? "تنبيهات الجهاز غير مفعّلة على الخادم بعد. تنبيهات داخل الاستوديو والصوت تعمل كما هي."
              : "Device notifications are not enabled on the server yet. In-Studio alerts and sound keep working.",
          )
        : null}
      {state === "ready" ? (
        <>
          {note(
            ar
              ? "استقبل تنبيهاً فورياً عند كل طلب جديد، حتى والجوال مقفل أو المتصفح مغلق."
              : "Get an instant alert for every new order, even when the phone is locked or the browser is closed.",
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => void enable()}
            className="min-h-11 rounded-lg bg-ink px-3 text-sm font-medium text-paper disabled:opacity-60"
          >
            {ar ? "تفعيل تنبيهات الطلبات" : "Enable order notifications"}
          </button>
        </>
      ) : null}
      {state === "enabled" ? (
        <>
          {note(
            ar
              ? "مفعّلة: سيصلك تنبيه عند كل طلب جديد حتى والجوال مقفل."
              : "On: you will be alerted for every new order, even when the phone is locked.",
          )}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void sendTest()}
              className="min-h-11 rounded-lg border border-line text-sm text-ink-soft disabled:opacity-60"
            >
              {ar ? "تنبيه تجريبي" : "Send test"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void disable()}
              className="min-h-11 rounded-lg border border-line text-sm text-ink-soft disabled:opacity-60"
            >
              {ar ? "إيقاف" : "Turn off"}
            </button>
          </div>
        </>
      ) : null}
      {message ? (
        <p role="status" aria-live="polite" className="text-xs text-muted">
          {message}
        </p>
      ) : null}
    </div>
  );
}
