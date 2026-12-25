import { createFileRoute, redirect } from "@tanstack/react-router";

/**
 * /signup is the URL people guess and external links/ads point at, but
 * account creation lives in /login?mode=signup. Redirect there instead
 * of serving a bare 404, preserving intent params (plan/theme/lang).
 */
export const Route = createFileRoute("/signup")({
  beforeLoad: ({ search }) => {
    const params = search as Record<string, unknown>;
    throw redirect({
      to: "/login",
      search: { ...params, mode: "signup" } as never,
      replace: true,
    });
  },
});
