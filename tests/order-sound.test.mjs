import assert from "node:assert/strict";
import testRunner from "node:test";
import { existsSync, readFileSync } from "node:fs";

import {
  ORDER_SOUND_PATTERNS,
  buildOrderSoundSchedule,
  clampOrderSoundVolume,
  createOrderSoundManager,
  parseOrderSoundPreferences,
} from "../src/lib/menu/order-sound.ts";

// Fake WebAudio: records every oscillator/gain the manager schedules.
// `outcomes` decides per play attempt whether scheduling throws (the
// browser refusing audio), mirroring the old HTMLAudio play() failures.
function createAudioHarness(outcomes = [true]) {
  const oscillators = [];
  const gains = [];
  let attempt = 0;
  let oscillatorsThisAttempt = 0;
  const oscillatorsPerPlay = ORDER_SOUND_PATTERNS[0].notes.length * 3;

  const param = (value = 0) => ({
    value,
    events: [],
    setValueAtTime(v, t) { this.value = v; this.events.push(["set", v, t]); },
    linearRampToValueAtTime(v, t) { this.events.push(["linear", v, t]); },
    exponentialRampToValueAtTime(v, t) { this.events.push(["exponential", v, t]); },
    cancelScheduledValues(t) { this.events.push(["cancel", t]); },
  });

  const context = {
    currentTime: 10,
    state: "suspended",
    destination: { kind: "destination" },
    resume: async () => { context.state = "running"; },
    createOscillator: () => {
      if (oscillatorsThisAttempt === 0) {
        const shouldPlay = outcomes[Math.min(attempt, outcomes.length - 1)] ?? true;
        attempt += 1;
        if (!shouldPlay) throw new Error("playback blocked");
      }
      oscillatorsThisAttempt = (oscillatorsThisAttempt + 1) % oscillatorsPerPlay;
      const oscillator = {
        type: "sine",
        frequency: param(),
        startedAt: null,
        stoppedAt: null,
        connect() {},
        start(t) { this.startedAt = t; },
        stop(t) { this.stoppedAt = t; },
      };
      oscillators.push(oscillator);
      return oscillator;
    },
    createGain: () => {
      const gain = { gain: param(1), connect() {} };
      gains.push(gain);
      return gain;
    },
    createDynamicsCompressor: () => ({ connect() {} }),
  };

  return {
    audioContextFactory: () => context,
    context,
    oscillators,
    gains,
    get attempts() { return attempt; },
  };
}

function createStorageHarness() {
  const values = new Map();
  return {
    values,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
}

testRunner("patterns are two/three harmonious notes with soft attack and decay", () => {
  assert.equal(ORDER_SOUND_PATTERNS.length, 3);
  for (const pattern of ORDER_SOUND_PATTERNS) {
    const schedule = buildOrderSoundSchedule(pattern.id, 0.8);
    assert.ok(schedule.length >= 2 && schedule.length <= 3, pattern.id);
    for (const note of schedule) {
      assert.ok(note.frequency >= 600 && note.frequency <= 1600, `${pattern.id} ${note.frequency}`);
      assert.ok(note.attack > 0 && note.attack <= 0.02, "soft attack, no click");
      assert.ok(note.duration >= 0.3, "smooth decay, not a beep");
      assert.ok(note.peak > 0 && note.peak <= 0.2, "clear but not harsh");
      assert.ok(note.harmonics[0] > 0 && note.harmonics[0] < 0.5);
    }
    const starts = schedule.map((note) => note.start);
    assert.deepEqual(starts, [...starts].sort((a, b) => a - b));
  }
  // Distinct patterns, not one beep at three pitches.
  const signatures = ORDER_SOUND_PATTERNS.map((p) => p.notes.map((n) => n.frequency).join(","));
  assert.equal(new Set(signatures).size, 3);
});

testRunner("volume is clamped and mapped through a perceptual curve", () => {
  assert.equal(clampOrderSoundVolume(2), 1);
  assert.equal(clampOrderSoundVolume(-1), 0);
  assert.equal(clampOrderSoundVolume(Number.NaN), 0.8);
  const full = buildOrderSoundSchedule("chime", 1)[0].masterGain;
  const half = buildOrderSoundSchedule("chime", 0.5)[0].masterGain;
  const silent = buildOrderSoundSchedule("chime", 0)[0].masterGain;
  assert.equal(silent, 0);
  assert.ok(half > 0 && half < full / 2, "50% slider sounds about half as loud");
  assert.ok(full <= 0.9, "headroom below clipping");
  // Unknown pattern falls back instead of throwing.
  assert.equal(buildOrderSoundSchedule("nope", 0.8).length, 3);
});

testRunner("preferences parse defensively", () => {
  assert.deepEqual(parseOrderSoundPreferences(null), { pattern: "chime", volume: 0.8 });
  assert.deepEqual(parseOrderSoundPreferences("not json"), { pattern: "chime", volume: 0.8 });
  assert.deepEqual(parseOrderSoundPreferences('{"pattern":"bell","volume":0.4}'), { pattern: "bell", volume: 0.4 });
  assert.deepEqual(parseOrderSoundPreferences('{"pattern":"siren","volume":9}'), { pattern: "chime", volume: 1 });
});

testRunner("order sound stays disabled until activation playback succeeds", async () => {
  const first = createAudioHarness([false]);
  const manager = createOrderSoundManager({ audioContextFactory: first.audioContextFactory, storage: null });
  assert.equal(manager.getState().enabled, false);
  assert.equal(await manager.activate(), false);
  assert.equal(manager.getState().enabled, false);

  const second = createAudioHarness([true]);
  const enabled = createOrderSoundManager({ audioContextFactory: second.audioContextFactory, storage: null });
  assert.equal(await enabled.activate(), true);
  assert.deepEqual(enabled.getState(), { enabled: true, muted: false, pattern: "chime", volume: 0.8 });
  // Fundamentals + 2 harmonics per note were actually scheduled.
  assert.equal(second.oscillators.length, 9);
  const fundamentals = second.oscillators.filter((o, i) => i % 3 === 0).map((o) => o.frequency.value);
  assert.deepEqual(fundamentals, [659.25, 987.77, 1318.51]);
  // Envelope: soft linear attack then exponential decay on every partial.
  const noteGain = second.gains[1].gain;
  assert.deepEqual(noteGain.events.map((e) => e[0]), ["set", "linear", "exponential"]);
});

testRunner("preview selects, enables, persists, and sounds even while muted", async () => {
  const storage = createStorageHarness();
  const harness = createAudioHarness([true, true, true]);
  const manager = createOrderSoundManager({ audioContextFactory: harness.audioContextFactory, storage });

  assert.equal(await manager.preview("bell"), true);
  assert.deepEqual(manager.getState(), { enabled: true, muted: false, pattern: "bell", volume: 0.8 });
  assert.equal(manager.hasStoredIntent(), true);

  manager.setVolume(0.35);
  manager.mute();
  assert.equal(await manager.playAlert(), false, "automatic alerts stay muted");
  assert.equal(await manager.preview("pulse"), true, "explicit listen still sounds");
  assert.equal(manager.getState().pattern, "pulse");
  assert.equal(manager.getState().muted, true);

  // A fresh manager (next session) restores pattern, volume, and mute.
  const reloaded = createOrderSoundManager({ audioContextFactory: createAudioHarness().audioContextFactory, storage });
  assert.deepEqual(reloaded.getState(), { enabled: false, muted: true, pattern: "pulse", volume: 0.35 });
  assert.equal(reloaded.hasStoredIntent(), true);
});

testRunner("disabled sound never attempts order playback", async () => {
  const harness = createAudioHarness([true]);
  const manager = createOrderSoundManager({ audioContextFactory: harness.audioContextFactory, storage: null });
  assert.equal(await manager.playForOrder("order-1"), false);
  assert.equal(await manager.playAlert(), false);
  assert.equal(harness.attempts, 0);
});

testRunner("same order id is played once only after successful playback", async () => {
  const harness = createAudioHarness([true, true, true]);
  const manager = createOrderSoundManager({ audioContextFactory: harness.audioContextFactory, storage: null });
  await manager.activate();
  assert.equal(await manager.playForOrder("order-1"), true);
  assert.equal(await manager.playForOrder("order-1"), false);
  assert.equal(await manager.playForOrder("order-2"), true);
  assert.equal(harness.attempts, 3);
});

testRunner("failed order playback is retryable and does not mark the order as played", async () => {
  const harness = createAudioHarness([true, false, true]);
  const manager = createOrderSoundManager({ audioContextFactory: harness.audioContextFactory, storage: null });
  await manager.activate();
  assert.equal(await manager.playForOrder("order-1"), false);
  assert.equal(await manager.playForOrder("order-1"), true);
  assert.equal(harness.attempts, 3);
});

testRunner("unlock after reload is silent and enables repeating alerts", async () => {
  const storage = createStorageHarness();
  const first = createAudioHarness([true]);
  const manager = createOrderSoundManager({ audioContextFactory: first.audioContextFactory, storage });
  assert.equal(manager.hasStoredIntent(), false);
  assert.equal(await manager.activate(), true);
  assert.equal(manager.hasStoredIntent(), true);

  const second = createAudioHarness([true, true, true]);
  const reloaded = createOrderSoundManager({ audioContextFactory: second.audioContextFactory, storage });
  assert.equal(reloaded.getState().enabled, false);
  assert.equal(await reloaded.unlock(), true);
  assert.equal(second.gains[0].gain.value, 0, "unlock schedules at zero master gain");
  assert.equal(reloaded.getState().enabled, true);
  // Repeat-until-confirmed path, gated by mute.
  assert.equal(await reloaded.playAlert(), true);
  assert.equal(await reloaded.playAlert(), true);
  reloaded.mute();
  assert.equal(await reloaded.playAlert(), false);
});

testRunner("no external audio file remains in the alert path", () => {
  const source = readFileSync("src/lib/menu/order-sound.ts", "utf8");
  assert.doesNotMatch(source, /order-alert\.wav|new Audio\(/);
  assert.match(source, /AudioContext/);
  assert.equal(existsSync("public/order-alert.wav"), false);
});

testRunner("StudioShell preserves visual alerts, vibration, repeat, and Push panel", () => {
  const source = readFileSync("src/components/studio-shell.tsx", "utf8");
  assert.match(source, /setOrderAlert\(latest\)/);
  assert.match(source, /new Notification\(/);
  assert.match(source, /window\.setInterval\(\(\) => void poll\(\), 20_000\)/);
  assert.match(source, /navigator\.vibrate\?\.\(\[200, 100, 200\]\)/);
  assert.match(source, /seenNewOrderIds/);
  assert.match(source, /addEventListener\("visibilitychange"/);
  assert.match(source, /hasStoredIntent\(\)/);
  assert.match(source, /playAlert\(\)/);
  assert.match(source, /<PushNotificationsPanel/);
  assert.match(source, /<OrderSoundPanel/);
  assert.match(source, /copy\.orderSound\.playbackFailed/);
});

testRunner("bell panel offers tone choice, listen, and volume with ar/en copy", () => {
  const panel = readFileSync("src/components/studio/order-sound-panel.tsx", "utf8");
  assert.match(panel, /ORDER_SOUND_PATTERNS\.map/);
  assert.match(panel, /onPreview\(pattern\.id\)/);
  assert.match(panel, /type="range"/);
  assert.match(panel, /copy\.orderSound\.preview/);
  assert.match(panel, /copy\.orderSound\.volume/);

  const i18n = readFileSync("src/lib/menu/i18n.ts", "utf8");
  assert.match(i18n, /preview: \{ ar: "سماع النغمة", en: "Listen" \}/);
  assert.match(i18n, /patternChime: \{ ar: "هادئة", en: "Gentle" \}/);
  assert.match(i18n, /patternBell: \{ ar: "واضحة", en: "Bright" \}/);
  assert.match(i18n, /patternPulse: \{ ar: "نبضتان", en: "Double pulse" \}/);
  assert.match(i18n, /volume: \{ ar: "مستوى الصوت", en: "Volume" \}/);
  assert.match(i18n, /enable: \{ ar: "تفعيل صوت الطلبات", en: "Enable order sound" \}/);
  assert.match(i18n, /mute: \{ ar: "كتم صوت الطلبات", en: "Mute order sound" \}/);
});
