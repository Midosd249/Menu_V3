import { createRouter } from "@tanstack/react-router";
import { AppErrorComponent } from "@/lib/error-component";
import { routeTree } from "./routeTree.gen";

function RoutePending() {
  return <div className="grid min-h-[40dvh] place-items-center px-4 py-16" role="status" aria-live="polite"><span className="text-sm text-muted">جارٍ التحميل…</span></div>;
}

export function getRouter() {
  return createRouter({ routeTree, defaultErrorComponent: AppErrorComponent, defaultPendingComponent: RoutePending, defaultPendingMs: 0, defaultPendingMinMs: 0 });
}
