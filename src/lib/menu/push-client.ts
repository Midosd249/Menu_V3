// Browser-side Web Push helpers for the Studio bell panel (batch D).
// Registration is opt-in: the service worker is only registered when the
// owner enables notifications (or to repair an existing subscription
// after permission was already granted) — never for every visitor.
import { urlBase64ToUint8Array, type PushSubscriptionInput } from "./push-core";

export type PushEnvironment = {
  supported: boolean;
  isIos: boolean;
  isStandalone: boolean;
  permission: "granted" | "denied" | "default" | "unknown";
};

export function detectPushEnvironment(): PushEnvironment {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return { supported: false, isIos: false, isStandalone: false, permission: "unknown" };
  }
  const ua = navigator.userAgent ?? "";
  const isIos =
    /iPad|iPhone|iPod/.test(ua) ||
    // iPadOS reports as Macintosh but has touch points.
    (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const isStandalone =
    window.matchMedia?.("(display-mode: standalone)").matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const supported =
    "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  const permission = "Notification" in window ? Notification.permission : "unknown";
  return { supported, isIos, isStandalone, permission };
}

export async function registerPushServiceWorker(): Promise<ServiceWorkerRegistration> {
  return navigator.serviceWorker.register("/sw.js", { scope: "/" });
}

/** Existing subscription without registering anything new, if present. */
export async function currentPushSubscription(): Promise<PushSubscription | null> {
  if (!("serviceWorker" in navigator)) return null;
  const registration = await navigator.serviceWorker.getRegistration("/");
  if (!registration) return null;
  return registration.pushManager.getSubscription();
}

export function serializeSubscription(
  subscription: PushSubscription,
): PushSubscriptionInput | null {
  const json = subscription.toJSON();
  const p256dh = json.keys?.p256dh;
  const auth = json.keys?.auth;
  if (!json.endpoint || !p256dh || !auth) return null;
  return { endpoint: json.endpoint, keys: { p256dh, auth } };
}

/**
 * Full opt-in from a user gesture: permission → SW → subscribe.
 * Returns the serialized subscription for the server to store, or throws
 * with a stable code the panel maps to guidance text.
 */
export async function subscribeThisDevice(
  publicKey: string,
): Promise<PushSubscriptionInput> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("permission-denied");
  const registration = await registerPushServiceWorker();
  await navigator.serviceWorker.ready;
  const existing = await registration.pushManager.getSubscription();
  const subscription =
    existing ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey) as BufferSource,
    }));
  const serialized = serializeSubscription(subscription);
  if (!serialized) throw new Error("subscription-invalid");
  return serialized;
}

/** Remove this device's browser subscription (server row removed separately). */
export async function unsubscribeThisDevice(): Promise<string | null> {
  const subscription = await currentPushSubscription();
  if (!subscription) return null;
  const endpoint = subscription.endpoint;
  await subscription.unsubscribe().catch(() => false);
  return endpoint;
}
