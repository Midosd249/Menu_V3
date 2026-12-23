import type { Lang } from "./types";

export type SharePayload = { title: string; text: string; url: string };
export type ShareOutcome = "shared" | "copied" | "cancelled" | "failed";

export function buildMenuSharePayload(input: {
  restaurantName: string;
  branchName?: string;
  url: string;
  lang: Lang;
}): SharePayload {
  const name = input.restaurantName.trim();
  const branch = (input.branchName ?? "").trim();
  const display = branch && branch !== name ? `${name} — ${branch}` : name;
  return {
    title: input.lang === "ar" ? `منيو ${display}` : `${display} menu`,
    text:
      input.lang === "ar"
        ? `شاهد منيو ${display} واطلب عبر واتساب:`
        : `See the ${display} menu and order on WhatsApp:`,
    url: input.url,
  };
}

type ShareNavigator = {
  share?: (data: SharePayload) => Promise<void>;
  canShare?: (data: SharePayload) => boolean;
  clipboard?: { writeText: (text: string) => Promise<void> };
};

/**
 * Web Share API when available, clipboard copy otherwise. A user cancelling
 * the native sheet is not an error and must not fall through to copying.
 */
export async function shareOrCopy(
  payload: SharePayload,
  nav: ShareNavigator | undefined = typeof navigator !== "undefined" ? navigator : undefined,
): Promise<ShareOutcome> {
  if (nav?.share && (nav.canShare ? nav.canShare(payload) : true)) {
    try {
      await nav.share(payload);
      return "shared";
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return "cancelled";
      // Fall through to clipboard on any other share failure.
    }
  }
  if (nav?.clipboard?.writeText) {
    try {
      await nav.clipboard.writeText(payload.url);
      return "copied";
    } catch {
      return "failed";
    }
  }
  return "failed";
}
