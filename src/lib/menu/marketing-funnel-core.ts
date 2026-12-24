// Marketing funnel measurement (audit batch 3, growth item 1).
//
// First-party only: events are recorded into our own database by a server
// function; no third-party analytics provider, no cookies, no personal
// data. The browser sends a random per-session id which the server stores
// only as a SHA-256 hash, plus closed-enum context (page/source/lang and
// optional plan/theme intent). There is deliberately no free-text field,
// so nothing a visitor types can ever land in this table.

export const MARKETING_FUNNEL_EVENTS = [
  "page_view",
  "cta_click",
  "managed_quote_click",
  "live_menu_click",
  "signup_view",
  "signup_submitted",
  "signup_completed",
  "workspace_created",
] as const;
export type MarketingFunnelEvent = (typeof MARKETING_FUNNEL_EVENTS)[number];

export const MARKETING_FUNNEL_PAGES = ["home", "pricing", "themes", "login", "onboarding"] as const;
export type MarketingFunnelPage = (typeof MARKETING_FUNNEL_PAGES)[number];

export const MARKETING_FUNNEL_SOURCES = [
  "header",
  "hero_self",
  "hero_managed",
  "hero_demo",
  "pricing_plan",
  "trust_managed",
  "live_menu",
  "themes",
  "footer_cta",
  "onboarding_managed",
] as const;
export type MarketingFunnelSource = (typeof MARKETING_FUNNEL_SOURCES)[number];

export type MarketingFunnelEventInput = {
  event: MarketingFunnelEvent;
  page: MarketingFunnelPage;
  source?: MarketingFunnelSource;
  lang?: "ar" | "en";
  plan?: "free" | "starter" | "pro";
  theme?: "essential" | "editorial" | "noir" | "heritage" | "gallery";
  /** Random per-session id generated in the browser; hashed server-side. */
  sessionId: string;
};

export type MarketingFunnelStage = {
  event: MarketingFunnelEvent;
  /** Distinct anonymous sessions that produced this event. */
  sessions: number;
  /** Total events recorded (clicks can repeat within a session). */
  events: number;
  /** Sessions as a share of page_view sessions; null when no page views. */
  shareOfPageViewSessions: number | null;
};

export type MarketingFunnelSummary = {
  rangeDays: number;
  stages: MarketingFunnelStage[];
  /** Distinct sessions per CTA source, most-clicked first. */
  ctaSources: Array<{ source: MarketingFunnelSource; sessions: number }>;
};

export type MarketingFunnelAggregateRow = {
  eventType: string;
  source: string | null;
  sessions: number;
  events: number;
};

/** Pure aggregation over per-event/source counts from the server query. */
export function buildMarketingFunnelSummary(
  rows: MarketingFunnelAggregateRow[],
  rangeDays: number,
): MarketingFunnelSummary {
  const byEvent = new Map<MarketingFunnelEvent, { sessions: number; events: number }>();
  const ctaSources: MarketingFunnelSummary["ctaSources"] = [];
  for (const row of rows) {
    if (!(MARKETING_FUNNEL_EVENTS as readonly string[]).includes(row.eventType)) continue;
    const event = row.eventType as MarketingFunnelEvent;
    const current = byEvent.get(event) ?? { sessions: 0, events: 0 };
    // Rows are grouped by (event, source); a session clicking two sources
    // is counted once per source here, so session totals are an upper
    // bound for multi-source events. Page/signup events carry no source,
    // so their session counts are exact.
    current.sessions += row.sessions;
    current.events += row.events;
    byEvent.set(event, current);
    if (
      (event === "cta_click" || event === "managed_quote_click" || event === "live_menu_click") &&
      row.source &&
      (MARKETING_FUNNEL_SOURCES as readonly string[]).includes(row.source)
    ) {
      ctaSources.push({ source: row.source as MarketingFunnelSource, sessions: row.sessions });
    }
  }
  const pageViewSessions = byEvent.get("page_view")?.sessions ?? 0;
  const stages = MARKETING_FUNNEL_EVENTS.map((event) => {
    const counts = byEvent.get(event) ?? { sessions: 0, events: 0 };
    return {
      event,
      sessions: counts.sessions,
      events: counts.events,
      shareOfPageViewSessions:
        pageViewSessions === 0 ? null : counts.sessions / pageViewSessions,
    };
  });
  ctaSources.sort((a, b) => b.sessions - a.sessions);
  return { rangeDays, stages, ctaSources };
}
