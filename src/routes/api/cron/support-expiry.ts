import { createFileRoute } from "@tanstack/react-router";
import { isAuthorizedCronRequest } from "@/lib/menu/lifecycle-emails";
import { runSupportExpiryReminders } from "@/lib/menu/support-reminders.server";

// Hourly: remind owner + platform admins before a support grant expires.
// Fails closed without CRON_SECRET, like the lifecycle cron.
async function handle(request: Request): Promise<Response> {
  if (!isAuthorizedCronRequest(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }
  try {
    const summary = await runSupportExpiryReminders();
    return Response.json({ ok: true, ...summary });
  } catch (err) {
    console.error("support expiry cron failed", err);
    return Response.json({ ok: false, error: "support_expiry_failed" }, { status: 500 });
  }
}

export const Route = createFileRoute("/api/cron/support-expiry")({
  server: { handlers: { GET: ({ request }) => handle(request), POST: ({ request }) => handle(request) } },
});
