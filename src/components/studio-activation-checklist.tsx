import { useState } from "react";
import { ArrowUpLeft, Camera, CheckCircle2, Circle, MessageCircle, QrCode, Rocket, Trash2 } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { useLang } from "@/lib/lang";
import { deriveMenuCompletion, type CompletionStepKey } from "@/lib/menu/completion";
import { useStudio } from "@/lib/menu/studio";
import { deleteSampleMenu } from "@/lib/menu/sample-menu";
import { managedSetupWhatsAppUrl } from "@/lib/menu/managed-setup";
import { cn } from "@/lib/utils";

// Same published support number as the marketing footer.
const SUPPORT_WHATSAPP_URL = "https://wa.me/966549598318";

const STEP_COPY: Record<CompletionStepKey, { titleAr: string; titleEn: string; bodyAr: string; bodyEn: string; ctaAr: string; ctaEn: string }> = {
  identity: {
    titleAr: "هوية المطعم والشعار", titleEn: "Restaurant identity & logo",
    bodyAr: "أضف الشعار أو صورة الغلاف حتى يتعرف الضيوف على مطعمك فوراً.",
    bodyEn: "Add your logo or cover so guests recognize your restaurant instantly.",
    ctaAr: "إكمال الهوية", ctaEn: "Complete identity",
  },
  menu: {
    titleAr: "أضف أصناف المنيو", titleEn: "Add your menu items",
    bodyAr: "أسرع طريق: صوّر منيوك الحالي وارفع الصورة أو PDF، وسنحوّله إلى مسودة تراجعها قبل الحفظ.",
    bodyEn: "Fastest path: photograph your current menu and upload the image or PDF; we draft it for your review before saving.",
    ctaAr: "صوّر منيوك الحالي", ctaEn: "Photograph your menu",
  },
  preview: {
    titleAr: "راجع المعاينة", titleEn: "Review the preview",
    bodyAr: "شاهد المنيو كما يراه الضيف على الجوال قبل النشر.",
    bodyEn: "See the menu as guests will on mobile before publishing.",
    ctaAr: "فتح المعاينة", ctaEn: "Open preview",
  },
  publish: {
    titleAr: "انشر المنيو", titleEn: "Publish the menu",
    bodyAr: "انشر متى ما جهزت؛ يمكنك البدء بأصناف قليلة وإكمال الباقي لاحقاً.",
    bodyEn: "Publish when ready; you can start with a few items and add the rest later.",
    ctaAr: "مراجعة ونشر", ctaEn: "Review & publish",
  },
  share: {
    titleAr: "شارك QR والرابط", titleEn: "Share QR & link",
    bodyAr: "اطبع رمز QR أو شارك الرابط مع ضيوفك.",
    bodyEn: "Print the QR code or share the link with your guests.",
    ctaAr: "فتح QR والمشاركة", ctaEn: "Open QR & sharing",
  },
};

export function StudioActivationChecklist() {
  const { lang } = useLang();
  const { snapshot, reload } = useStudio();
  const completion = deriveMenuCompletion(snapshot);
  const [confirmDeleteSample, setConfirmDeleteSample] = useState(false);
  const [deletingSample, setDeletingSample] = useState(false);
  const [sampleError, setSampleError] = useState("");
  const ar = lang === "ar";

  // Published: shrink to a compact share strip so completed restaurants
  // are not nagged by the full checklist.
  if (completion.isComplete) {
    return (
      <section aria-label={ar ? "المنيو منشور" : "Menu published"} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-paper px-5 py-4 shadow-sm">
        <div className="flex items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-ink text-paper"><QrCode className="size-5" aria-hidden /></span>
          <div>
            <p className="font-semibold">{ar ? "منيوك منشور وجاهز للضيوف" : "Your menu is live for guests"}</p>
            <p className="text-sm text-muted">{ar ? "شارك رمز QR أو الرابط، وأكمل الأصناف متى شئت." : "Share the QR or link, and keep adding items anytime."}</p>
          </div>
        </div>
        <Link to="/studio/qr" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-ink px-4 text-sm font-medium text-paper hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {ar ? STEP_COPY.share.ctaAr : STEP_COPY.share.ctaEn}
          <ArrowUpLeft className="size-4" aria-hidden />
        </Link>
      </section>
    );
  }

  const primary = completion.nextStep ?? completion.steps[0];
  const primaryCopy = STEP_COPY[primary.key];

  return (
    <section aria-labelledby="studio-activation-title" className="overflow-hidden rounded-2xl border border-line bg-paper shadow-sm">
      <div className="grid gap-5 p-5 sm:p-6 lg:grid-cols-[1.15fr_.85fr] lg:items-center">
        <div className="grid gap-4">
          <div className="flex items-start gap-3">
            <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-ink text-paper">
              <Rocket className="size-5" aria-hidden />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-accent">{ar ? "ابدأ من هنا" : "Start here"}</p>
              <h2 id="studio-activation-title" className="mt-1 text-xl font-semibold tracking-tight">
                {completion.menuEmpty
                  ? (ar ? "صوّر منيوك الحالي وسنجهّز المسودة" : "Photograph your current menu and we will draft it")
                  : (ar ? "لنحوّل حسابك إلى منيو جاهز للضيوف" : "Turn your account into a guest-ready menu")}
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">
                {completion.menuEmpty
                  ? (ar ? "لا حاجة لإدخال كل صنف يدوياً. ارفع صورة أو PDF لمنيوك الحالي، راجع المسودة، ثم انشر. يمكنك البدء بأصناف قليلة وإكمال الباقي لاحقاً." : "No need to type every item. Upload a photo or PDF of your current menu, review the draft, then publish. Start with a few items and add the rest later.")
                  : (ar ? "مسار قصير وواضح من دخول الاستديو إلى أول نتيجة فعلية." : "A short path from entering Studio to a real customer-facing result.")}
              </p>
            </div>
          </div>

          {completion.hasSampleMenu ? (
            <div className="grid gap-3 rounded-xl border border-dashed border-accent/60 bg-sand/30 p-4" data-sample-menu-banner>
              <div>
                <p className="text-sm font-semibold">{ar ? "هذا منيو نموذجي للتجربة" : "This is a sample menu to try"}</p>
                <p className="mt-1 text-xs leading-5 text-muted">
                  {ar
                    ? `زرعنا ${completion.sampleProductCount} أصناف موسومة «مثال» لتجرّب المعاينة والنشر وQR فوراً. احذفها بضغطة واحدة واستبدلها بمنيوك الحقيقي: صوّره، أو استورده، أو نجهّزه عنك.`
                    : `We seeded ${completion.sampleProductCount} items labelled "example" so you can try preview, publishing and QR right away. Delete them in one tap and replace them with your real menu: photograph it, import it, or let us set it up.`}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link to="/studio/preview" className="inline-flex min-h-11 items-center justify-center rounded-lg border border-line bg-paper px-3 text-sm font-medium text-ink hover:bg-sand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  {ar ? "جرّب المعاينة الآن" : "Try the preview now"}
                </Link>
                <Link to="/studio/import" className="inline-flex min-h-11 items-center justify-center rounded-lg border border-line bg-paper px-3 text-sm font-medium text-ink hover:bg-sand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  {ar ? "استبدله بمنيوّي: صوّر/استورد" : "Replace with my menu: photo/import"}
                </Link>
                <a href={managedSetupWhatsAppUrl(ar ? "ar" : "en")} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center justify-center rounded-lg border border-line bg-paper px-3 text-sm font-medium text-ink hover:bg-sand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  {ar ? "نجهّزه عنك — اطلب عرضاً" : "We set it up — request a quote"}
                </a>
                {confirmDeleteSample ? (
                  <button
                    type="button"
                    disabled={deletingSample}
                    onClick={async () => {
                      setDeletingSample(true);
                      setSampleError("");
                      try {
                        const result = await deleteSampleMenu();
                        if (!result.ok) throw new Error(result.error);
                        setConfirmDeleteSample(false);
                        await reload();
                      } catch (err) {
                        setSampleError(err instanceof Error && err.message ? err.message : (ar ? "تعذر حذف المنيو النموذجي." : "Could not delete the sample menu."));
                      } finally {
                        setDeletingSample(false);
                      }
                    }}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-bad px-3 text-sm font-medium text-paper hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Trash2 className="size-4" aria-hidden />
                    {deletingSample ? (ar ? "جارٍ الحذف…" : "Deleting…") : (ar ? "تأكيد حذف الأصناف النموذجية فقط" : "Confirm: delete sample items only")}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteSample(true)}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-bad/50 px-3 text-sm font-medium text-bad hover:bg-bad/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Trash2 className="size-4" aria-hidden />
                    {ar ? "حذف المنيو النموذجي" : "Delete sample menu"}
                  </button>
                )}
              </div>
              {sampleError ? <p className="text-sm text-bad" role="alert">{sampleError}</p> : null}
            </div>
          ) : null}

          <div className="grid gap-2">
            {completion.steps.map((step, index) => {
              const copy = STEP_COPY[step.key];
              const isPrimary = step.key === primary.key;
              return (
                <div key={step.key} className={cn("grid gap-3 rounded-xl border p-3 sm:grid-cols-[auto_1fr_auto] sm:items-center", isPrimary ? "border-ink bg-sand/30" : "border-line bg-paper")}>
                  <div className="grid size-8 place-items-center rounded-full border border-line bg-paper" aria-hidden="true">
                    {step.state === "done" ? <CheckCircle2 className="size-5 text-good" /> : <Circle className={cn("size-5", step.state === "current" ? "text-ink" : "text-muted")} />}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs text-muted">{ar ? `${index + 1} من ${completion.steps.length}` : `${index + 1} of ${completion.steps.length}`}</p>
                    <p className="mt-0.5 font-medium">{ar ? copy.titleAr : copy.titleEn}</p>
                    <p className="mt-1 text-xs leading-5 text-muted">{ar ? copy.bodyAr : copy.bodyEn}</p>
                  </div>
                  {step.state === "locked" ? (
                    <span className="inline-flex min-h-11 items-center justify-center px-3 text-xs text-muted">{ar ? "بعد الخطوة السابقة" : "After the previous step"}</span>
                  ) : (
                    <Link to={step.href as never} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-line px-3 text-sm font-medium text-ink hover:bg-sand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      {ar ? copy.ctaAr : copy.ctaEn}
                      <ArrowUpLeft className="size-4" aria-hidden />
                    </Link>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <aside className="grid gap-4 rounded-2xl border border-line bg-sand/20 p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold">{ar ? "التقدم" : "Progress"}</p>
              <p className="mt-1 text-xs text-muted">{ar ? `${completion.completedCount} من ${completion.steps.length} مراحل مكتملة` : `${completion.completedCount} of ${completion.steps.length} steps complete`}</p>
            </div>
            <span className="tabular text-2xl font-semibold">{completion.progressPercent}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-paper" role="progressbar" aria-label={(ar ? "تقدم الإكمال " : "Completion progress ") + completion.progressPercent + "%"} aria-valuemin={0} aria-valuemax={100} aria-valuenow={completion.progressPercent}>
            <div className="h-full rounded-full bg-ink" style={{ width: completion.progressPercent + "%" }} />
          </div>
          <div className="rounded-xl border border-line bg-paper p-4">
            <p className="text-sm font-semibold">{ar ? "الخطوة التالية" : "Next step"}</p>
            <p className="mt-2 text-sm leading-6 text-muted">{ar ? primaryCopy.bodyAr : primaryCopy.bodyEn}</p>
            <Link to={primary.href as never} className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-ink px-4 text-sm font-medium text-paper hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {completion.menuEmpty ? <Camera className="size-4" aria-hidden /> : null}
              {ar ? primaryCopy.ctaAr : primaryCopy.ctaEn}
              <ArrowUpLeft className="size-4" aria-hidden />
            </Link>
            {completion.menuEmpty ? (
              <div className="mt-3 grid gap-2 text-sm">
                <Link to="/studio/menu" className="inline-flex min-h-11 items-center justify-center rounded-lg border border-line px-3 font-medium text-ink hover:bg-sand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  {ar ? "إضافة الأصناف يدوياً" : "Add items manually"}
                </Link>
                <Link to="/studio/import" className="inline-flex min-h-11 items-center justify-center rounded-lg border border-line px-3 font-medium text-ink hover:bg-sand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  {ar ? "استيراد ملف CSV" : "Import a CSV file"}
                </Link>
                <a href={SUPPORT_WHATSAPP_URL} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-line px-3 font-medium text-ink hover:bg-sand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <MessageCircle className="size-4" aria-hidden />
                  {ar ? "اطلب مساعدة عبر واتساب" : "Ask for help on WhatsApp"}
                </a>
              </div>
            ) : null}
          </div>
        </aside>
      </div>
    </section>
  );
}
