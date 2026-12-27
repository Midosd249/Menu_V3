/* Menuun Web Push service worker (batch D, 2026-12-27).
 *
 * Deliberately tiny and static: push display + click routing +
 * subscription renewal only. NO app-shell caching — a stale cached
 * Studio is worse than no cache, and offline support is a separate
 * decision. Registered opt-in from the Studio bell panel, scope "/".
 */

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  // iOS requires a visible notification for every push; show one always,
  // even if the payload is missing or malformed.
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = {};
  }
  const title = typeof payload.title === "string" && payload.title
    ? payload.title
    : "طلب جديد في Menuun";
  const url = typeof payload.url === "string" && payload.url.startsWith("/studio/")
    ? payload.url
    : "/studio/orders";
  const newCount = Number(payload.newCount) || 0;

  const show = self.registration.showNotification(title, {
    body: typeof payload.body === "string" ? payload.body : "",
    icon: "/menuun-app-icon.svg",
    badge: "/menuun-app-icon.svg",
    tag: typeof payload.tag === "string" ? payload.tag : "menuun-order",
    renotify: true,
    vibrate: [200, 100, 200],
    data: { url, orderId: payload.orderId ?? null },
  });

  const badge = (async () => {
    try {
      if ("setAppBadge" in navigator) {
        if (newCount > 0) await navigator.setAppBadge(newCount);
        else await navigator.clearAppBadge();
      }
    } catch {
      /* Badging is best-effort. */
    }
  })();

  // Tell open Studio windows so foreground polling does not double-alert
  // (sound/toast) for an order the push already announced.
  const notifyClients = (async () => {
    if (!payload.orderId) return;
    const windows = await self.clients.matchAll({
      type: "window",
      includeUncontrolled: true,
    });
    for (const client of windows) {
      client.postMessage({ type: "menuun:order-push", orderId: payload.orderId });
    }
  })();

  event.waitUntil(Promise.all([show, badge, notifyClients]));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target =
    event.notification.data && typeof event.notification.data.url === "string"
      ? event.notification.data.url
      : "/studio/orders";
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      for (const client of windows) {
        const clientUrl = new URL(client.url);
        if (clientUrl.origin === self.location.origin && clientUrl.pathname.startsWith("/studio")) {
          await client.focus();
          if ("navigate" in client) {
            try {
              await client.navigate(target);
              return;
            } catch {
              /* Fall through to opening a window. */
            }
          } else {
            return;
          }
        }
      }
      await self.clients.openWindow(target);
    })(),
  );
});

self.addEventListener("pushsubscriptionchange", (event) => {
  // The push service rotated the subscription: re-subscribe with the same
  // application server key, then ask any open Studio window to re-register
  // the new endpoint with the server (authenticated server function).
  // If no window is open, the bell panel re-registers silently on next
  // Studio visit because permission is already granted.
  event.waitUntil(
    (async () => {
      const options = event.oldSubscription && event.oldSubscription.options;
      if (options) {
        try {
          await self.registration.pushManager.subscribe(options);
        } catch {
          /* Panel repair on next visit covers this. */
        }
      }
      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      for (const client of windows) {
        client.postMessage({ type: "menuun:push-subscription-changed" });
      }
    })(),
  );
});
