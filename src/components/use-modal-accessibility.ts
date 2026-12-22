import { useEffect, useRef, type RefObject } from "react";

/**
 * Shared dialog focus management for public-menu surfaces (Batch C audit):
 * focus moves into the dialog on open, Tab is trapped inside, Escape
 * closes, and focus returns to the opener on close. Extracted from the
 * shared renderer so Signal/Heritage dialogs behave identically instead
 * of leaving focus behind the overlay.
 */
export function useModalAccessibility(
  open: boolean,
  close: () => void,
  dialogRef: RefObject<HTMLElement | null>,
  initialFocusRef?: RefObject<HTMLElement | null>,
) {
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    if (!open) return;
    const restore = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const frame = requestAnimationFrame(() => (initialFocusRef?.current ?? dialogRef.current)?.focus());
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeRef.current();
        return;
      }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          "a[href],button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex]:not([tabindex='-1'])",
        ),
      ).filter((el) => el.getAttribute("aria-hidden") !== "true");
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("keydown", onKeyDown);
      restore?.focus();
    };
    // dialogRef/initialFocusRef are stable refs; close is read via closeRef
    // so re-renders inside the dialog never steal focus back to the opener.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
}
