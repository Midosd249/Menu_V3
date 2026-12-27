import assert from "node:assert/strict";
import testRunner from "node:test";
import { readFileSync } from "node:fs";

import { createOrderSoundManager } from "../src/lib/menu/order-sound.ts";

function createAudioHarness(outcomes) {
  const calls = [];
  let index = 0;
  const audioFactory = () => {
    const shouldPlay = outcomes[Math.min(index++, outcomes.length - 1)] ?? true;
    const audio = {
      preload: "auto",
      currentTime: 0,
      play: async () => {
        if (!shouldPlay) throw new Error("playback blocked");
      },
    };
    calls.push(audio);
    return audio;
  };
  return { audioFactory, calls };
}

testRunner("order sound stays disabled until activation playback succeeds", async () => {
  const first = createAudioHarness([false]);
  const manager = createOrderSoundManager({ audioFactory: first.audioFactory, storage: null });

  assert.deepEqual(manager.getState(), { enabled: false, muted: false });
  assert.equal(await manager.activate(), false);
  assert.deepEqual(manager.getState(), { enabled: false, muted: false });

  const second = createAudioHarness([true]);
  const enabled = createOrderSoundManager({ audioFactory: second.audioFactory, storage: null });
  assert.equal(await enabled.activate(), true);
  assert.deepEqual(enabled.getState(), { enabled: true, muted: false });
});

testRunner("test sound uses the same playback path and reports failure", async () => {
  const failed = createAudioHarness([true, false]);
  const manager = createOrderSoundManager({ audioFactory: failed.audioFactory, storage: null });

  assert.equal(await manager.activate(), true);
  assert.equal(await manager.test(), false);
  assert.equal(failed.calls.length, 2);
});

testRunner("mute and unmute gate test playback", async () => {
  const harness = createAudioHarness([true, true]);
  const manager = createOrderSoundManager({ audioFactory: harness.audioFactory, storage: null });

  await manager.activate();
  manager.mute();
  assert.deepEqual(manager.getState(), { enabled: true, muted: true });
  assert.equal(await manager.playForOrder("order-muted"), false);
  assert.equal(await manager.test(), true);
  manager.unmute();
  assert.deepEqual(manager.getState(), { enabled: true, muted: false });
  assert.equal(await manager.test(), true);
  assert.equal(harness.calls.length, 3);
});

testRunner("disabled sound never attempts order playback", async () => {
  const harness = createAudioHarness([true]);
  const manager = createOrderSoundManager({ audioFactory: harness.audioFactory, storage: null });

  assert.equal(await manager.playForOrder("order-1"), false);
  assert.equal(harness.calls.length, 0);
});

testRunner("same order id is played once only after successful playback", async () => {
  const harness = createAudioHarness([true, true, true]);
  const manager = createOrderSoundManager({ audioFactory: harness.audioFactory, storage: null });

  await manager.activate();
  assert.equal(await manager.playForOrder("order-1"), true);
  assert.equal(await manager.playForOrder("order-1"), false);
  assert.equal(await manager.playForOrder("order-2"), true);
  assert.equal(harness.calls.length, 3);
});

testRunner("failed order playback is retryable and does not mark the order as played", async () => {
  const harness = createAudioHarness([true, false, true]);
  const manager = createOrderSoundManager({ audioFactory: harness.audioFactory, storage: null });

  await manager.activate();
  assert.equal(await manager.playForOrder("order-1"), false);
  assert.equal(await manager.playForOrder("order-1"), true);
  assert.equal(harness.calls.length, 3);
});

testRunner("different order ids have independent playback state", async () => {
  const harness = createAudioHarness([true, true, true]);
  const manager = createOrderSoundManager({ audioFactory: harness.audioFactory, storage: null });

  await manager.activate();
  assert.equal(await manager.playForOrder("order-1"), true);
  assert.equal(await manager.playForOrder("order-2"), true);
  assert.equal(await manager.playForOrder("order-1"), false);
  assert.equal(harness.calls.length, 3);
});

testRunner("StudioShell preserves visual alerts, Browser Notifications, and polling while adding sound", () => {
  const source = readFileSync("src/components/studio-shell.tsx", "utf8");

  assert.match(source, /setOrderAlert\(latest\)/);
  assert.match(source, /new Notification\(/);
  assert.match(source, /window\.setInterval\(\(\) => void poll\(\), 20_000\)/);
  assert.match(source, /getOrderNotificationSummary/);
  assert.match(source, /copy\.orderSound\.enable/);
  assert.match(source, /copy\.orderSound\.test/);
  assert.match(source, /copy\.orderSound\.mute/);
  assert.match(source, /copy\.orderSound\.unmute/);
  assert.match(source, /copy\.orderSound\.activationFailed/);
  assert.match(source, /copy\.orderSound\.playbackFailed/);
});

testRunner("order sound copy contains Arabic and English labels", () => {
  const source = readFileSync("src/lib/menu/i18n.ts", "utf8");

  assert.match(source, /enable: \{ ar: "تفعيل صوت الطلبات", en: "Enable order sound" \}/);
  assert.match(source, /test: \{ ar: "اختبار الصوت", en: "Test sound" \}/);
  assert.match(source, /mute: \{ ar: "كتم صوت الطلبات", en: "Mute order sound" \}/);
  assert.match(source, /unmute: \{ ar: "إلغاء كتم صوت الطلبات", en: "Unmute order sound" \}/);
});

function createStorageHarness() {
  const values = new Map();
  return {
    values,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
}

testRunner("activation persists intent and a fresh manager can unlock from it", async () => {
  const storage = createStorageHarness();
  const first = createAudioHarness([true]);
  const manager = createOrderSoundManager({ audioFactory: first.audioFactory, storage });
  assert.equal(manager.hasStoredIntent(), false);
  assert.equal(await manager.activate(), true);
  assert.equal(manager.hasStoredIntent(), true);

  // Next session: disabled until unlock, intent remembered.
  const second = createAudioHarness([true, true]);
  const reloaded = createOrderSoundManager({ audioFactory: second.audioFactory, storage });
  assert.deepEqual(reloaded.getState(), { enabled: false, muted: false });
  assert.equal(reloaded.hasStoredIntent(), true);
  assert.equal(await reloaded.unlock(), true);
  assert.deepEqual(reloaded.getState(), { enabled: true, muted: false });
});

testRunner("playAlert repeats while unconfirmed and respects mute", async () => {
  const harness = createAudioHarness([true, true, true, true]);
  const manager = createOrderSoundManager({ audioFactory: harness.audioFactory, storage: null });
  assert.equal(await manager.playAlert(), false);
  await manager.activate();
  assert.equal(await manager.playAlert(), true);
  assert.equal(await manager.playAlert(), true);
  manager.mute();
  assert.equal(await manager.playAlert(), false);
  assert.equal(harness.calls.length, 3);
});

testRunner("StudioShell repeats alert, vibrates, rechecks on return, and dedupes by visible ids", () => {
  const source = readFileSync("src/components/studio-shell.tsx", "utf8");
  assert.match(source, /navigator\.vibrate\?\.\(\[200, 100, 200\]\)/);
  assert.match(source, /seenNewOrderIds/);
  assert.match(source, /newOrderIds/);
  assert.match(source, /addEventListener\("visibilitychange"/);
  assert.match(source, /addEventListener\("online"/);
  assert.match(source, /addEventListener\("focus"/);
  assert.match(source, /hasStoredIntent\(\)/);
  assert.match(source, /playAlert\(\)/);
  // Notification construction is isolated in its own try/catch.
  assert.match(source, /try \{[\s\S]*?new Notification\([\s\S]*?\} catch \{ \/\* device notifications unavailable/);
});
