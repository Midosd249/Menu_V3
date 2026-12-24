// Security response headers (audit batch 3, growth/security).
//
// Single source of truth consumed by the Nitro middleware
// (server/middleware/security-headers.ts). vercel.json repeats the same
// values so static assets served by Vercel's edge carry them too; a test
// (tests/audit-batch-3-growth.test.mjs) asserts the two never drift.
//
// Deliberate choices, so the app keeps working:
// - script-src/style-src keep 'unsafe-inline': the root document ships an
//   inline theme script and React/TanStack inline styles. The CSP still
//   blocks loading scripts/styles from any third-party origin.
// - img-src allows https:/data:/blob:: tenant product photos are data URLs
//   or arbitrary external https URLs chosen by the restaurant.
// - font-src allows cdn.jsdelivr.net: the pinned Fontsource webfonts.
// - frame-ancestors allows grok.com: the owner's live preview embeds the
//   app in an iframe. X-Frame-Options is intentionally omitted because it
//   cannot express that allowlist and would break the preview; modern
//   browsers enforce frame-ancestors instead.
// - HSTS has no `preload`: that is effectively irreversible and needs an
//   explicit owner decision.

export const SECURITY_HEADERS: ReadonlyArray<readonly [string, string]> = [
  [
    "content-security-policy",
    [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data: https://cdn.jsdelivr.net",
      "connect-src 'self' https: wss:",
      "media-src 'self' data: blob: https:",
      "worker-src 'self' blob:",
      "manifest-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'self' https://grok.com https://*.grok.com",
    ].join("; "),
  ],
  ["strict-transport-security", "max-age=31536000; includeSubDomains"],
  ["x-content-type-options", "nosniff"],
  ["referrer-policy", "no-referrer"],
  [
    "permissions-policy",
    "camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), display-capture=(), accelerometer=(), gyroscope=(), magnetometer=(), midi=(), fullscreen=(self), autoplay=(self)",
  ],
  ["cross-origin-opener-policy", "same-origin-allow-popups"],
];
