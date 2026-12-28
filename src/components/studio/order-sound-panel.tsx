import { Play, Volume2, VolumeX } from "lucide-react";
import { copy, t } from "@/lib/menu/i18n";
import {
  ORDER_SOUND_PATTERNS,
  type OrderSoundPatternId,
  type OrderSoundState,
} from "@/lib/menu/order-sound";
import { cn } from "@/lib/utils";

const PATTERN_LABELS: Record<OrderSoundPatternId, { ar: string; en: string }> = {
  chime: copy.orderSound.patternChime,
  bell: copy.orderSound.patternBell,
  pulse: copy.orderSound.patternPulse,
};

/**
 * Bell-panel order-sound controls: pick one of three synthesized tones
 * (tapping a tone hears and selects it — that tap is also the enabling
 * gesture), listen again, set the volume, mute automatic alerts.
 * Preferences persist in the sound manager (localStorage).
 */
export function OrderSoundPanel({
  lang,
  state,
  onPreview,
  onVolumeChange,
  onMute,
  onUnmute,
}: {
  lang: "ar" | "en";
  state: OrderSoundState;
  onPreview: (pattern?: OrderSoundPatternId) => void;
  onVolumeChange: (volume: number) => void;
  onMute: () => void;
  onUnmute: () => void;
}) {
  const volumePercent = Math.round(state.volume * 100);
  return (
    <div className="grid gap-3 rounded-xl border border-line p-3" data-order-sound-panel>
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-semibold text-ink">{t(copy.orderSound.pattern, lang)}</p>
        <p className="text-xs text-muted">
          {state.enabled
            ? state.muted
              ? t(copy.orderSound.muted, lang)
              : t(copy.orderSound.enabled, lang)
            : t(copy.orderSound.enable, lang)}
        </p>
      </div>
      <div className="grid grid-cols-3 gap-2" role="group" aria-label={t(copy.orderSound.pattern, lang)}>
        {ORDER_SOUND_PATTERNS.map((pattern) => {
          const selected = state.pattern === pattern.id;
          return (
            <button
              key={pattern.id}
              type="button"
              aria-pressed={selected}
              onClick={() => onPreview(pattern.id)}
              className={cn(
                "flex min-h-11 items-center justify-center gap-1.5 rounded-lg border px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                selected
                  ? "border-ink bg-ink font-semibold text-paper"
                  : "border-line text-ink-soft hover:bg-sand",
              )}
            >
              <Play className="size-3.5 shrink-0" aria-hidden="true" />
              {t(PATTERN_LABELS[pattern.id], lang)}
            </button>
          );
        })}
      </div>
      <p className="text-xs leading-5 text-muted">{t(copy.orderSound.patternHint, lang)}</p>
      <label className="grid gap-1.5">
        <span className="flex items-center justify-between text-xs font-medium text-ink-soft">
          <span>{t(copy.orderSound.volume, lang)}</span>
          <span dir="ltr">{volumePercent}%</span>
        </span>
        <input
          type="range"
          min={10}
          max={100}
          step={5}
          value={Math.max(10, volumePercent)}
          aria-label={t(copy.orderSound.volume, lang)}
          onChange={(event) => onVolumeChange(Number(event.target.value) / 100)}
          className="h-11 w-full accent-current text-ink"
        />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onPreview()}
          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-line text-sm text-ink-soft hover:bg-sand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Play className="size-4" aria-hidden="true" />
          {t(copy.orderSound.preview, lang)}
        </button>
        {state.muted ? (
          <button
            type="button"
            onClick={onUnmute}
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-line text-sm text-ink-soft hover:bg-sand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Volume2 className="size-4" aria-hidden="true" />
            {t(copy.orderSound.unmute, lang)}
          </button>
        ) : (
          <button
            type="button"
            onClick={onMute}
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-line text-sm text-ink-soft hover:bg-sand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <VolumeX className="size-4" aria-hidden="true" />
            {t(copy.orderSound.mute, lang)}
          </button>
        )}
      </div>
    </div>
  );
}
