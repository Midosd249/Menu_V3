import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { buildActivationFunnel, type FunnelAccountFacts } from "./activation-funnel.ts";
import {
  MANAGED_SETUP_TURNAROUND_HOURS,
  SUPPORT_WHATSAPP_NUMBER,
  managedSetupWhatsAppUrl,
} from "./managed-setup.ts";

const NOW = new Date("2026-12-21T12:00:00.000Z");

function account(partial: Partial<FunnelAccountFacts>): FunnelAccountFacts {
  return {
    registeredAt: "2026-12-01T12:00:00.000Z",
    emailVerified: false,
    workspaceAt: null,
    firstProductAt: null,
    published: false,
    paid: false,
    ...partial,
  };
}

test("funnel counts stages, conversions and drop-offs", () => {
  const funnel = buildActivationFunnel(
    [
      account({}),
      account({ emailVerified: true }),
      account({ emailVerified: true, workspaceAt: "2026-12-01T18:00:00.000Z" }),
      account({
        emailVerified: true,
        workspaceAt: "2026-12-02T12:00:00.000Z",
        firstProductAt: "2026-12-03T12:00:00.000Z",
        published: true,
      }),
      account({
        emailVerified: true,
        workspaceAt: "2026-12-01T13:00:00.000Z",
        firstProductAt: "2026-12-01T15:00:00.000Z",
        published: true,
        paid: true,
      }),
    ],
    null,
    NOW,
  );
  assert.equal(funnel.cohortSize, 5);
  assert.deepEqual(
    funnel.stages.map((stage) => [stage.id, stage.count]),
    [
      ["registered", 5],
      ["workspace", 3],
      ["firstProduct", 2],
      ["published", 2],
      ["paid", 1],
    ],
  );
  const workspace = funnel.stages[1];
  assert.equal(funnel.emailVerifiedCount, 4);
  assert.equal(workspace.conversionFromPrevious, 3 / 5);
  assert.equal(workspace.conversionFromRegistered, 3 / 5);
  assert.equal(workspace.droppedFromPrevious, 2);
  assert.equal(funnel.stages[0].conversionFromPrevious, null);
});

test("median transition only where real timestamps exist", () => {
  const funnel = buildActivationFunnel(
    [
      account({
        emailVerified: true,
        workspaceAt: "2026-12-01T14:00:00.000Z", // +2h
        firstProductAt: "2026-12-01T20:00:00.000Z", // +6h after workspace
        published: true,
        paid: true,
      }),
      account({
        emailVerified: true,
        workspaceAt: "2026-12-02T12:00:00.000Z", // +24h
        firstProductAt: "2026-12-04T12:00:00.000Z", // +48h after workspace
        published: true,
      }),
      account({
        emailVerified: true,
        workspaceAt: "2026-12-01T13:00:00.000Z", // +1h
        firstProductAt: "2026-12-01T16:00:00.000Z", // +3h after workspace
      }),
    ],
    null,
    NOW,
  );
  const byId = Object.fromEntries(funnel.stages.map((stage) => [stage.id, stage]));
  assert.equal(byId.workspace.medianHoursFromPrevious, 2);
  assert.equal(byId.firstProduct.medianHoursFromPrevious, 6);
  // No stored timestamps for these milestones: UNKNOWN, never invented.
  assert.equal(byId.published.medianHoursFromPrevious, null);
  assert.equal(byId.paid.medianHoursFromPrevious, null);
});

test("range filters the cohort by registration date", () => {
  const accounts = [
    account({ registeredAt: "2026-12-20T12:00:00.000Z", emailVerified: true }),
    account({ registeredAt: "2026-11-01T12:00:00.000Z", emailVerified: true }),
    account({ registeredAt: "2026-01-01T12:00:00.000Z", emailVerified: true }),
  ];
  assert.equal(buildActivationFunnel(accounts, 30, NOW).cohortSize, 1);
  assert.equal(buildActivationFunnel(accounts, 90, NOW).cohortSize, 2);
  assert.equal(buildActivationFunnel(accounts, null, NOW).cohortSize, 3);
});

test("empty cohort yields null conversions, not NaN", () => {
  const funnel = buildActivationFunnel([], 30, NOW);
  assert.equal(funnel.cohortSize, 0);
  for (const stage of funnel.stages) {
    assert.equal(stage.count, 0);
    assert.equal(stage.conversionFromRegistered, null);
    assert.equal(stage.medianHoursFromPrevious, null);
  }
});

test("managed setup WhatsApp link uses the published support number and encodes Arabic", () => {
  const ar = managedSetupWhatsAppUrl("ar");
  assert.ok(ar.startsWith(`https://wa.me/${SUPPORT_WHATSAPP_NUMBER}?text=`));
  assert.ok(decodeURIComponent(ar.split("?text=")[1]).includes("تجهيز المنيو"));
  const en = managedSetupWhatsAppUrl("en");
  assert.ok(decodeURIComponent(en.split("?text=")[1]).includes("managed menu setup"));
  assert.equal(MANAGED_SETUP_TURNAROUND_HOURS, 48);

  const footer = readFileSync(new URL("../../components/marketing-footer.tsx", import.meta.url), "utf8");
  assert.ok(
    footer.includes(SUPPORT_WHATSAPP_NUMBER),
    "offer number matches the support number published in the footer",
  );
});

test("funnel server function is platform-admin gated and returns aggregates only", () => {
  const source = readFileSync(new URL("./platform-activation-funnel.ts", import.meta.url), "utf8");
  assert.ok(source.includes("requirePlatformAdmin"));
  assert.ok(source.includes("is_platform_admin"));
  assert.ok(!source.includes('"email"'), "no email column selected");
  assert.ok(!source.includes("phoneNumber"), "no phone column selected");
  assert.ok(source.includes("monthly_price_sar > 0"), "paid means a priced plan");
});

test("unverified workspace creators never produce conversion above 100%", () => {
  const funnel = buildActivationFunnel(
    [
      account({ workspaceAt: "2026-12-01T13:00:00.000Z" }),
      account({ workspaceAt: "2026-12-01T14:00:00.000Z", published: true }),
      account({ emailVerified: true }),
    ],
    null,
    NOW,
  );
  assert.equal(funnel.emailVerifiedCount, 1);
  for (const stage of funnel.stages) {
    assert.ok((stage.conversionFromPrevious ?? 0) <= 1, stage.id);
  }
  const counts = funnel.stages.map((stage) => stage.count);
  assert.deepEqual(counts, [...counts].sort((a, b) => b - a), "monotonic");
});
