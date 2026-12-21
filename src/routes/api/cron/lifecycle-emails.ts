import { createFileRoute } from "@tanstack/react-router";
import { isAuthorizedCronRequest } from "@/lib/menu/lifecycle-emails";
import { runLifecycleEmails } from "@/lib/menu/lifecycle-emails.server";

// Vercel Cron entry point for activation lifecycle emails.
// Activation (owner, in Vercel): set CRON_SECRET (>= 16 chars) and apply
// migration 20261024090000_activation_lifecycle_emails.sql before the first
// scheduled run. Without the secret this endpoint fails closed with 401.
async function handle(request: Request): Promise<Response> {
  if (!isAuthorizedCronRequest(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }
  try {
    const summary = await runLifecycleEmails();
    return Response.json({ ok: true, ...summary });
  } catch (err) {
    console.error("lifecycle emails cron failed", err);
    return Response.json({ ok: false, error: "lifecycle_run_failed" }, { status: 500 });
  }
}

export const Route = createFileRoute("/api/cron/lifecycle-emails")({
  server: {
    handlers: {
      GET: ({ request }) => handle(request),
      POST: ({ request }) => handle(request),
    },
  },
});
