import { createFileRoute } from "@tanstack/react-router";
import { StudioMenuWorkspacePage } from "@/components/studio-menu-workspace-page";

export const Route = createFileRoute("/studio/menu")({
  // Global Studio search deep-links a product/category via ?q=.
  validateSearch: (search: Record<string, unknown>): { q?: string } => ({
    q: typeof search.q === "string" && search.q.trim() ? search.q : undefined,
  }),
  component: StudioMenuWorkspacePage,
});
