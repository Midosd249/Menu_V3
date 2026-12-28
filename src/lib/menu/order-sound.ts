// Order alert sound: a designed WebAudio chime synthesized in the browser —
// no audio file to load, cache, or 404. Three selectable patterns, each two
// or three harmonious notes with a soft attack and a long smooth decay
// (fundamental + quiet harmonics through a compressor, so it stays clear
// without the harshness of a single square-wave beep). Pattern and volume
// persist locally; enable/mute intent keeps its original storage keys.

const MUTE_STORAGE_KEY = "menuun:order-sound-muted";
const ENABLED_STORAGE_KEY = "menuun:order-sound-enabled";
const PREFERENCES_STORAGE_KEY = "menuun:order-sound-preferences";

export type OrderSoundPatternId = "chime" | "bell" | "pulse";

export type OrderSoundNote = {
  /** Fundamental frequency in Hz. */
  frequency: number;
  /** Seconds after the alert starts. */
  start: number;
  /** Seconds until the note has fully decayed. */
  duration: number;
  /** Peak gain of the fundamental before the master volume (0..1). */
  peak: number;
  waveform: OscillatorType;
  /** Relative gains of the 2nd and 3rd harmonics (bell-like sheen). */
  harmonics: readonly [number, number];
};

export type OrderSoundPattern = {
  id: OrderSoundPatternId;
  notes: readonly OrderSoundNote[];
};

export const ORDER_SOUND_PATTERNS: readonly OrderSoundPattern[] = [
  {
    // هادئة — rising E5 → B5 → E6, soft sine with a gentle sheen.
    id: "chime",
    notes: [
      { frequency: 659.25, start: 0, duration: 0.55, peak: 0.16, waveform: "sine", harmonics: [0.32, 0.1] },
      { frequency: 987.77, start: 0.18, duration: 0.65, peak: 0.17, waveform: "sine", harmonics: [0.32, 0.1] },
      { frequency: 1318.51, start: 0.36, duration: 0.95, peak: 0.18, waveform: "sine", harmonics: [0.3, 0.09] },
    ],
  },
  {
    // واضحة — A5 → D6 → F#6, brighter triangle, carries across a kitchen.
    id: "bell",
    notes: [
      { frequency: 880, start: 0, duration: 0.5, peak: 0.17, waveform: "triangle", harmonics: [0.38, 0.14] },
      { frequency: 1174.66, start: 0.16, duration: 0.55, peak: 0.18, waveform: "triangle", harmonics: [0.38, 0.14] },
      { frequency: 1479.98, start: 0.32, duration: 0.85, peak: 0.19, waveform: "triangle", harmonics: [0.36, 0.12] },
    ],
  },
  {
    // نبضتان — G5, G5, then D6: two short pulses resolving upward.
    id: "pulse",
    notes: [
      { frequency: 783.99, start: 0, duration: 0.34, peak: 0.18, waveform: "sine", harmonics: [0.3, 0.1] },
      { frequency: 783.99, start: 0.24, duration: 0.34, peak: 0.18, waveform: "sine", harmonics: [0.3, 0.1] },
      { frequency: 1174.66, start: 0.48, duration: 0.8, peak: 0.19, waveform: "sine", harmonics: [0.3, 0.1] },
    ],
  },
];

export const DEFAULT_ORDER_SOUND_PATTERN: OrderSoundPatternId = "chime";
export const DEFAULT_ORDER_SOUND_VOLUME = 0.8;

export type OrderSoundPreferences = {
  pattern: OrderSoundPatternId;
  /** 0..1 */
  volume: number;
};

export type OrderSoundState = {
  enabled: boolean;
  muted: boolean;
  pattern: OrderSoundPatternId;
  volume: number;
};

export function isOrderSoundPatternId(value: unknown): value is OrderSoundPatternId {
  return ORDER_SOUND_PATTERNS.some((pattern) => pattern.id === value);
}

export function clampOrderSoundVolume(value: unknown): number {
  const numeric = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numeric)) return DEFAULT_ORDER_SOUND_VOLUME;
  return Math.min(1, Math.max(0, numeric));
}

export function parseOrderSoundPreferences(raw: string | null): OrderSoundPreferences {
  const fallback: OrderSoundPreferences = {
    pattern: DEFAULT_ORDER_SOUND_PATTERN,
    volume: DEFAULT_ORDER_SOUND_VOLUME,
  };
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw) as Partial<OrderSoundPreferences> | null;
    if (!parsed || typeof parsed !== "object") return fallback;
    return {
      pattern: isOrderSoundPatternId(parsed.pattern) ? parsed.pattern : fallback.pattern,
      volume: clampOrderSoundVolume(parsed.volume),
    };
  } catch {
    return fallback;
  }
}

export type ScheduledOrderSoundNote = OrderSoundNote & {
  /** Seconds for the soft attack to reach peak. */
  attack: number;
  /** Master gain for this alert (perceptual volume curve applied). */
  masterGain: number;
};

/**
 * Pure scheduling: the exact notes/envelope a pattern will play at a volume.
 * Kept separate from the AudioContext plumbing so it is unit-testable.
 */
export function buildOrderSoundSchedule(
  pattern: OrderSoundPatternId,
  volume: number,
): ScheduledOrderSoundNote[] {
  const definition =
    ORDER_SOUND_PATTERNS.find((candidate) => candidate.id === pattern) ??
    ORDER_SOUND_PATTERNS[0];
  // Perceptual curve: slider 50% should sound about half as loud, and even
  // 100% stays below clipping once harmonics sum (compressor is the guard).
  const masterGain = 0.9 * Math.pow(clampOrderSoundVolume(volume), 1.5);
  return definition.notes.map((note) => ({
    ...note,
    attack: Math.min(0.02, note.duration / 4),
    masterGain,
  }));
}

type AudioParamLike = {
  value: number;
  setValueAtTime: (value: number, time: number) => void;
  linearRampToValueAtTime: (value: number, time: number) => void;
  exponentialRampToValueAtTime: (value: number, time: number) => void;
  cancelScheduledValues?: (time: number) => void;
};

type OscillatorLike = {
  type: OscillatorType;
  frequency: AudioParamLike;
  connect: (destination: unknown) => void;
  start: (time?: number) => void;
  stop: (time?: number) => void;
};

type GainLike = {
  gain: AudioParamLike;
  connect: (destination: unknown) => void;
};

export type OrderSoundAudioContextLike = {
  currentTime: number;
  state: string;
  destination: unknown;
  resume: () => Promise<void>;
  createOscillator: () => OscillatorLike;
  createGain: () => GainLike;
  createDynamicsCompressor?: () => GainLike & Record<string, AudioParamLike>;
};

type OrderSoundManagerOptions = {
  audioContextFactory?: () => OrderSoundAudioContextLike;
  storage?: Pick<Storage, "getItem" | "setItem"> | null;
};

const getDefaultStorage = (): Storage | null => {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

const createDefaultAudioContext = (): OrderSoundAudioContextLike => {
  const AudioContextCtor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextCtor) throw new Error("WebAudio unavailable");
  return new AudioContextCtor() as unknown as OrderSoundAudioContextLike;
};

export function createOrderSoundManager(options: OrderSoundManagerOptions = {}) {
  const audioContextFactory = options.audioContextFactory ?? createDefaultAudioContext;
  const storage = options.storage === undefined ? getDefaultStorage() : options.storage;
  const playedOrderIds = new Set<string>();
  const playingOrderIds = new Set<string>();
  let enabled = false;
  let muted = false;
  let preferences: OrderSoundPreferences = {
    pattern: DEFAULT_ORDER_SOUND_PATTERN,
    volume: DEFAULT_ORDER_SOUND_VOLUME,
  };
  try {
    muted = storage?.getItem(MUTE_STORAGE_KEY) === "1";
    preferences = parseOrderSoundPreferences(storage?.getItem(PREFERENCES_STORAGE_KEY) ?? null);
  } catch {
    // Local preference persistence is best effort.
  }

  let context: OrderSoundAudioContextLike | null = null;
  let activeNodes: { oscillator: OscillatorLike; gain: GainLike }[] = [];

  const getState = (): OrderSoundState => ({
    enabled,
    muted,
    pattern: preferences.pattern,
    volume: preferences.volume,
  });

  const persistPreferences = () => {
    try {
      storage?.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(preferences));
    } catch {
      // Local preference persistence is best effort.
    }
  };

  const stopActive = () => {
    if (!context) return;
    const now = context.currentTime;
    for (const { oscillator, gain } of activeNodes) {
      try {
        gain.gain.cancelScheduledValues?.(now);
        gain.gain.setValueAtTime(gain.gain.value, now);
        gain.gain.linearRampToValueAtTime(0.0001, now + 0.03);
        oscillator.stop(now + 0.05);
      } catch {
        // Already stopped.
      }
    }
    activeNodes = [];
  };

  /**
   * Schedule one alert. `silent` proves the browser allows audio (unlock
   * after reload) without sounding the chime.
   */
  const playChime = async (silent = false): Promise<boolean> => {
    try {
      context ??= audioContextFactory();
      if (context.state === "suspended") await context.resume();
      if (context.state !== "running") return false;

      stopActive();
      const startAt = context.currentTime + 0.01;
      const schedule = buildOrderSoundSchedule(preferences.pattern, preferences.volume);

      const master = context.createGain();
      master.gain.value = silent ? 0 : (schedule[0]?.masterGain ?? 0);
      if (context.createDynamicsCompressor) {
        const compressor = context.createDynamicsCompressor();
        master.connect(compressor);
        compressor.connect(context.destination);
      } else {
        master.connect(context.destination);
      }

      for (const note of schedule) {
        const noteStart = startAt + note.start;
        const noteEnd = noteStart + note.duration;
        const partials: { multiplier: number; gain: number }[] = [
          { multiplier: 1, gain: note.peak },
          { multiplier: 2, gain: note.peak * note.harmonics[0] },
          { multiplier: 3, gain: note.peak * note.harmonics[1] },
        ];
        for (const partial of partials) {
          const oscillator = context.createOscillator();
          oscillator.type = note.waveform;
          oscillator.frequency.value = note.frequency * partial.multiplier;
          const gain = context.createGain();
          // Soft attack, then a long exponential decay — a chime, not a beep.
          gain.gain.setValueAtTime(0.0001, noteStart);
          gain.gain.linearRampToValueAtTime(partial.gain, noteStart + note.attack);
          gain.gain.exponentialRampToValueAtTime(0.0001, noteEnd);
          oscillator.connect(gain);
          gain.connect(master);
          oscillator.start(noteStart);
          oscillator.stop(noteEnd + 0.05);
          activeNodes.push({ oscillator, gain });
        }
      }
      return true;
    } catch {
      return false;
    }
  };

  const saveIntent = () => {
    try {
      storage?.setItem(ENABLED_STORAGE_KEY, "1");
    } catch {
      // Local preference persistence is best effort.
    }
  };

  const setPattern = (pattern: OrderSoundPatternId): OrderSoundState => {
    if (isOrderSoundPatternId(pattern)) {
      preferences = { ...preferences, pattern };
      persistPreferences();
    }
    return getState();
  };

  const setVolume = (volume: number): OrderSoundState => {
    preferences = { ...preferences, volume: clampOrderSoundVolume(volume) };
    persistPreferences();
    return getState();
  };

  const activate = async (pattern?: OrderSoundPatternId): Promise<boolean> => {
    if (pattern) setPattern(pattern);
    const success = await playChime();
    if (success) {
      enabled = true;
      // Remember the intent: next session re-unlocks on first interaction
      // instead of staying silent until the bell panel is reopened.
      saveIntent();
    }
    return success;
  };

  const hasStoredIntent = (): boolean => {
    try {
      return storage?.getItem(ENABLED_STORAGE_KEY) === "1";
    } catch {
      return false;
    }
  };

  /** Re-unlock after reload using a stored intent + a user gesture. */
  const unlock = async (): Promise<boolean> => {
    if (enabled) return true;
    const success = await playChime(true);
    if (success) {
      enabled = true;
      saveIntent();
    }
    return success;
  };

  /**
   * Hear the selected (or given) pattern right now. An explicit preview is
   * also the enabling gesture, and it sounds even while alerts are muted —
   * mute governs automatic alerts, not a tap on "listen".
   */
  const preview = async (pattern?: OrderSoundPatternId): Promise<boolean> => {
    if (pattern) setPattern(pattern);
    const success = await playChime();
    if (success) {
      enabled = true;
      saveIntent();
    }
    return success;
  };

  /** Repeat alert while a new order stays unconfirmed (no per-order dedupe). */
  const playAlert = async (): Promise<boolean> => {
    if (!enabled || muted) return false;
    return playChime();
  };

  const test = async (): Promise<boolean> => {
    if (!enabled) return false;
    return playChime();
  };

  const setMuted = (value: boolean) => {
    muted = value;
    if (value) stopActive();
    try {
      storage?.setItem(MUTE_STORAGE_KEY, value ? "1" : "0");
    } catch {
      // Local preference persistence is best effort.
    }
  };

  const playForOrder = async (orderId: string): Promise<boolean> => {
    if (!enabled || muted || playedOrderIds.has(orderId) || playingOrderIds.has(orderId)) {
      return false;
    }

    playingOrderIds.add(orderId);
    const success = await playChime();
    playingOrderIds.delete(orderId);

    if (success) playedOrderIds.add(orderId);
    return success;
  };

  return {
    getState,
    activate,
    hasStoredIntent,
    unlock,
    preview,
    setPattern,
    setVolume,
    playAlert,
    test,
    mute: () => setMuted(true),
    unmute: () => setMuted(false),
    playForOrder,
  };
}
