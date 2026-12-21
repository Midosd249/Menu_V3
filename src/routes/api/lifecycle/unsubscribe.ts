import { createFileRoute } from "@tanstack/react-router";
import { unsubscribeFromLifecycleEmails } from "@/lib/menu/lifecycle-emails.server";

// Signed unsubscribe link included in every lifecycle email footer.
// The token is an HMAC of the user id; no login is required and no account
// data is exposed. GET renders a confirmation page; POST supports one-click
// unsubscribe clients.
function page(ok: boolean): Response {
  const title = ok ? "تم إيقاف رسائل المتابعة" : "رابط غير صالح";
  const body = ok
    ? "لن تصلك رسائل متابعة التفعيل بعد الآن. رسائل الحساب الأساسية (مثل استعادة كلمة المرور) ستستمر كالمعتاد."
    : "تعذر التحقق من هذا الرابط. إن استمرت الرسائل، تواصل مع دعم Menuun عبر واتساب.";
  return new Response(
    `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title} — Menuun</title></head><body style="margin:0;background:#f7f4ef;font-family:Arial,sans-serif;color:#1d1b18"><main style="max-width:480px;margin:64px auto;padding:24px"><div style="background:#fff;border:1px solid #e7e0d6;border-radius:18px;padding:32px"><p style="margin:0 0 8px;font-size:14px;font-weight:700;letter-spacing:.08em">MENUUN</p><h1 style="margin:0 0 12px;font-size:24px">${title}</h1><p style="margin:0;font-size:16px;line-height:1.7;color:#5e5952">${body}</p></div></main></body></html>`,
    { status: ok ? 200 : 400, headers: { "Content-Type": "text/html; charset=utf-8" } },
  );
}

async function handle(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const userId = url.searchParams.get("u") ?? "";
  const token = url.searchParams.get("t") ?? "";
  try {
    const ok = await unsubscribeFromLifecycleEmails(userId, token);
    return page(ok);
  } catch (err) {
    console.error("lifecycle unsubscribe failed", err);
    return page(false);
  }
}

export const Route = createFileRoute("/api/lifecycle/unsubscribe")({
  server: {
    handlers: {
      GET: ({ request }) => handle(request),
      POST: ({ request }) => handle(request),
    },
  },
});
