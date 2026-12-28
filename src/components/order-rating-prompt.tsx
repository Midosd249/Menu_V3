import { useEffect, useState } from "react";
import { Star } from "lucide-react";
import { getOrderRatingState, submitOrderRating, type OrderRatingState } from "@/lib/menu/guest-ratings";
import { RATING_COMMENT_MAX } from "@/lib/menu/guest-ratings-core";
import type { Lang } from "@/lib/menu/types";

// Post-order rating prompt shared by every theme's success dialog. It asks
// the server whether this device may rate this order and renders nothing
// otherwise (ratings disabled, already rated, migration pending, …), so no
// theme needs to know the rules and no fake prompt ever appears.
export function OrderRatingPrompt({ orderId, lang }: { orderId: string; lang: Lang }) {
  const isAr = lang === "ar";
  const [state, setState] = useState<OrderRatingState | null>(null);
  const [selected, setSelected] = useState(0);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    void getOrderRatingState({ data: { orderId } })
      .then((result) => { if (!cancelled && result.ok) setState(result.data); })
      .catch(() => { /* prompt simply stays hidden */ });
    return () => { cancelled = true; };
  }, [orderId]);

  if (!state) return null;
  if (state.alreadyRated) {
    return (
      <p role="status" className="mt-4 rounded-xl bg-sand/60 px-4 py-3 text-sm text-ink">
        {isAr ? `شكراً! قيّمت هذا الطلب ${state.rating ?? ""} من 5.` : `Thank you! You rated this order ${state.rating ?? ""}/5.`}
      </p>
    );
  }
  if (!state.eligible) return null;

  const submit = async () => {
    if (!selected || submitting) return;
    setSubmitting(true);
    setError("");
    try {
      const result = await submitOrderRating({ data: { orderId, rating: selected, comment: comment.trim() || undefined } });
      if (result.ok) setState(result.data);
      else setError(result.error);
    } catch {
      setError(isAr ? "تعذر حفظ تقييمك حالياً. حاول مرة أخرى." : "Your rating could not be saved. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mt-4 grid gap-3 rounded-xl border border-line bg-paper p-4 text-start">
      <p className="text-sm font-medium text-ink">{isAr ? "كيف كانت تجربتك؟" : "How was your experience?"}</p>
      <div className="flex items-center gap-1" role="radiogroup" aria-label={isAr ? "التقييم بالنجوم" : "Star rating"}>
        {[1, 2, 3, 4, 5].map((value) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={selected === value}
            aria-label={isAr ? `${value} من 5` : `${value} of 5`}
            onClick={() => setSelected(value)}
            className="grid size-11 place-items-center rounded-full text-accent transition hover:bg-sand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <Star className="size-6" aria-hidden="true" fill={value <= selected ? "currentColor" : "none"} />
          </button>
        ))}
      </div>
      <label className="grid gap-1 text-sm text-muted">
        {isAr ? "تعليق (اختياري)" : "Comment (optional)"}
        <textarea
          value={comment}
          onChange={(event) => setComment(event.target.value.slice(0, RATING_COMMENT_MAX))}
          maxLength={RATING_COMMENT_MAX}
          rows={2}
          className="min-h-16 rounded-lg border border-line bg-paper p-3 text-sm text-ink"
          placeholder={isAr ? "اكتب ملاحظتك للمطعم…" : "Write a note for the restaurant…"}
        />
      </label>
      {error ? <p role="alert" className="rounded-lg bg-bad/10 p-3 text-sm text-bad">{error}</p> : null}
      <button
        type="button"
        disabled={!selected || submitting}
        onClick={() => void submit()}
        className="h-11 w-full rounded-xl bg-ink text-sm font-medium text-paper disabled:bg-sand disabled:text-muted"
      >
        {submitting ? (isAr ? "جارٍ الحفظ…" : "Saving…") : isAr ? "إرسال التقييم" : "Send rating"}
      </button>
    </div>
  );
}
