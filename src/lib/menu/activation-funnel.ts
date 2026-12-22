// Activation funnel derivation (Phase 4). Pure rules over per-account
// milestone facts aggregated server-side from existing tables; no event
// table and no personal data leave the server — only stage aggregates.
//
// Timestamp availability (VERIFIED against migrations):
// - registered: "user"."createdAt"
// - email verified: "user"."emailVerified" boolean only, NO timestamp
// - workspace: min(tenants.created_at) for owned tenants
// - first item: min(products.created_at) across owned tenants
// - published: tenants.is_published boolean only, NO published_at column
// - paid: tenant_subscriptions status='active' on a priced plan; the moment
//   payment happened is not recorded (updated_at moves for other reasons)
// Median transition times are therefore only derivable for
// registered→workspace and workspace→first item; the rest stay null
// (UNKNOWN) instead of being invented.

export type FunnelRangeDays = 30 | 90 | null; // null = all time

export type FunnelAccountFacts = {
  registeredAt: string;
  emailVerified: boolean;
  workspaceAt: string | null;
  firstProductAt: string | null;
  published: boolean;
  paid: boolean;
};

export type FunnelStageId =
  | "registered"
  | "workspace"
  | "firstProduct"
  | "published"
  | "paid";

export type FunnelStage = {
  id: FunnelStageId;
  count: number;
  /** Share of the previous stage, 0..1; null for the first stage or when previous is 0. */
  conversionFromPrevious: number | null;
  /** Share of all registered in the cohort, 0..1; null when cohort is empty. */
  conversionFromRegistered: number | null;
  /** Accounts present in the previous stage but not this one (>= 0). */
  droppedFromPrevious: number;
  /** Median hours from the previous milestone; null when not derivable. */
  medianHoursFromPrevious: number | null;
};

export type ActivationFunnel = {
  rangeDays: FunnelRangeDays;
  cohortSize: number;
  /** Side metric, not a funnel stage: verification is not a prerequisite
   * for creating a workspace, so sequencing it produced >100% rates. */
  emailVerifiedCount: number;
  stages: FunnelStage[];
};

const STAGE_ORDER: FunnelStageId[] = [
  "registered",
  "workspace",
  "firstProduct",
  "published",
  "paid",
];

function reached(account: FunnelAccountFacts, stage: FunnelStageId): boolean {
  switch (stage) {
    case "registered":
      return true;
    case "workspace":
      return account.workspaceAt !== null;
    case "firstProduct":
      return account.firstProductAt !== null;
    case "published":
      return account.published;
    case "paid":
      return account.paid;
  }
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function hoursBetween(fromIso: string | null, toIso: string | null): number | null {
  if (!fromIso || !toIso) return null;
  const from = new Date(fromIso).getTime();
  const to = new Date(toIso).getTime();
  if (Number.isNaN(from) || Number.isNaN(to) || to < from) return null;
  return (to - from) / 3_600_000;
}

/** Median transition into `stage`; only stages with real timestamps qualify. */
function medianTransitionHours(accounts: FunnelAccountFacts[], stage: FunnelStageId): number | null {
  const durations: number[] = [];
  for (const account of accounts) {
    const hours =
      stage === "workspace"
        ? hoursBetween(account.registeredAt, account.workspaceAt)
        : stage === "firstProduct"
          ? hoursBetween(account.workspaceAt, account.firstProductAt)
          : null;
    if (hours !== null) durations.push(hours);
  }
  return median(durations);
}

export function buildActivationFunnel(
  accounts: FunnelAccountFacts[],
  rangeDays: FunnelRangeDays,
  now: Date = new Date(),
): ActivationFunnel {
  const cutoff = rangeDays === null ? null : now.getTime() - rangeDays * 86_400_000;
  const cohort = accounts.filter((account) => {
    const registered = new Date(account.registeredAt).getTime();
    if (Number.isNaN(registered)) return false;
    return cutoff === null || registered >= cutoff;
  });

  // Cumulative/nested: an account counts at a stage only if it reached
  // every earlier stage, so counts are monotonic and no conversion can
  // exceed 100% (e.g. published after deleting all products).
  const counts = STAGE_ORDER.map((stage, index) =>
    cohort.filter((account) =>
      STAGE_ORDER.slice(0, index + 1).every((earlier) => reached(account, earlier)),
    ).length,
  );

  const stages: FunnelStage[] = STAGE_ORDER.map((id, index) => {
    const count = counts[index];
    const previous = index === 0 ? null : counts[index - 1];
    return {
      id,
      count,
      conversionFromPrevious:
        previous === null || previous === 0 ? null : count / previous,
      conversionFromRegistered: cohort.length === 0 ? null : count / cohort.length,
      droppedFromPrevious: previous === null ? 0 : Math.max(0, previous - count),
      medianHoursFromPrevious: medianTransitionHours(cohort, id),
    };
  });

  return { rangeDays, cohortSize: cohort.length, emailVerifiedCount: cohort.filter((a) => a.emailVerified).length, stages };
}
