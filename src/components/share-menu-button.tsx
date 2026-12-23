import { useEffect, useRef, useState } from "react";
import { Check, Share2 } from "lucide-react";
import { buildMenuSharePayload, shareOrCopy, type ShareOutcome } from "@/lib/menu/share";
import type { Lang } from "@/lib/menu/types";
import { cn } from "@/lib/utils";

type Props = {
  lang: Lang;
  restaurantName: string;
  branchName?: string;
  /** Absolute menu URL; defaults to the current page URL without tracking params. */
  url?: string;
  variant?: "chip" | "icon" | "button";
  className?: string;
};

function currentMenuUrl(): string {
  if (typeof window === "undefined") return "";
  const url = new URL(window.location.href);
  // Share the clean canonical menu link, not QR/table/tracking parameters.
  for (const param of ["src", "table", "theme", "branch"]) url.searchParams.delete(param);
  return url.toString();
}

/**
 * Share the published menu: native Web Share sheet where available
 * (WhatsApp/Instagram/etc. on phones), copy-link fallback elsewhere.
 */
export function ShareMenuButton({ lang, restaurantName, branchName, url, variant = "chip", className }: Props) {
  const [outcome, setOutcome] = useState<ShareOutcome | null>(null);
  const timer = useRef<number | null>(null);

  useEffect(() => () => {
    if (timer.current) window.clearTimeout(timer.current);
  }, []);

  async function onShare() {
    const payload = buildMenuSharePayload({
      restaurantName,
      branchName,
      url: url ?? currentMenuUrl(),
      lang,
    });
    const result = await shareOrCopy(payload);
    if (result === "cancelled") return;
    setOutcome(result);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setOutcome(null), 2500);
  }

  const label =
    outcome === "copied"
      ? lang === "ar" ? "تم نسخ الرابط" : "Link copied"
      : outcome === "failed"
        ? lang === "ar" ? "تعذّرت المشاركة" : "Share failed"
        : lang === "ar" ? "مشاركة المنيو" : "Share menu";
  const Icon = outcome === "copied" ? Check : Share2;

  if (variant === "icon") {
    return (
      <span className="relative inline-flex">
        <button
          type="button"
          onClick={() => void onShare()}
          aria-label={label}
          title={label}
          data-share-menu-button
          className={cn(
            "grid size-11 shrink-0 place-items-center rounded-xl border border-line bg-paper text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink",
            className,
          )}
        >
          <Icon className="size-5" aria-hidden="true" />
        </button>
        {outcome ? (
          <span role="status" className="absolute -bottom-8 end-0 z-30 whitespace-nowrap rounded-lg bg-ink px-2.5 py-1 text-xs text-paper shadow-lg">
            {label}
          </span>
        ) : null}
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={() => void onShare()}
      aria-label={label}
      data-share-menu-button
      className={cn(
        variant === "button"
          ? "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-ink px-4 text-sm font-medium text-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          : "inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-xl bg-paper/10 px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper",
        className,
      )}
    >
      <Icon className="size-4" aria-hidden="true" />
      <span role={outcome ? "status" : undefined}>{label}</span>
    </button>
  );
}
