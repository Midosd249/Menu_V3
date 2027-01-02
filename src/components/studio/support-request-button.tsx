import { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  Clock3,
  ChevronDown,
  Headset,
  History,
  LoaderCircle,
  LogOut,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";
import { Sheet } from "@/components/state-panel";
import { Button } from "@/components/ui/button";
import {
  exitSupportSession,
  getSupportSessionInfo,
  extendSupport,
  getMySupportState,
  requestSupport,
  revokeSupport,
} from "@/lib/menu/support";
import type { Lang, Role } from "@/lib/menu/types";

/**
 * «اطلب مساعدة Menuun» — owner-granted, time-boxed support access.
 *
 * The owner grants Menuun support a temporary, revocable permission from
 * inside Studio; support never asks for (and never receives) the owner's
 * password. Customer order phone numbers stay masked for support, and
 * billing / team management / workspace deletion are out of reach.
 *
 * Mount once in the Studio shell with the snapshot `lang` and `role`:
 * - normal roles: a fixed help button (above the mobile bottom nav)
 *   opening a sheet with the request form, the active grant (revoke /
 *   extend) and a human-readable audit trail. Renders nothing when the
 *   feature is unavailable or the member is not the workspace owner.
 * - `support_view` / `support_edit`: a fixed support-mode banner with an
 *   exit button instead of the help button.
 */

export type SupportButtonRole = Role | "support_view" | "support_edit";

type SupportReason = "managed_setup" | "fix" | "training" | "complaint" | "other";
type SupportMode = "view" | "edit";

type SupportGrant = {
  id: string;
  reason: string;
  mode: string;
  expiresAt: string;
  enteredAt: string | null;
  createdAt: string;
};

type SupportState = {
  available: boolean;
  isOwner: boolean;
  grant: SupportGrant | null;
  audit: Array<{ id: string; label: string; createdAt: string }>;
};

const REASONS: Array<{
  key: SupportReason;
  ar: string;
  en: string;
  hintAr: string;
  hintEn: string;
  mode: SupportMode;
  hours: 24 | 48 | 168;
}> = [
  {
    key: "managed_setup",
    ar: "عمل منيوّي كاملاً عني بعد إعطائكم المعلومات كاملة",
    en: "Build my full menu for me after I provide all the information",
    hintAr: "يبني فريق Menuun منيوّك من المعلومات التي ترسلها لنا.",
    hintEn: "The Menuun team builds your menu from the information you send us.",
    mode: "edit",
    hours: 48 as const,
  },
  {
    key: "fix",
    ar: "إصلاح مشكلة",
    en: "Fix a problem",
    hintAr: "خلل أو شيء لا يعمل كما يجب في مساحة عملك.",
    hintEn: "Something broken or not working in your workspace.",
    mode: "edit",
    hours: 24 as const,
  },
  {
    key: "training",
    ar: "تدريب",
    en: "Training",
    hintAr: "شرح عملي داخل حسابك على استخدام الاستوديو.",
    hintEn: "A hands-on walkthrough of Studio inside your account.",
    mode: "view",
    hours: 24 as const,
  },
  {
    key: "complaint",
    ar: "شكوى",
    en: "Complaint",
    hintAr: "مراجعة شكوى أو ملاحظة لديك على الخدمة.",
    hintEn: "Review a complaint or concern about the service.",
    mode: "view",
    hours: 24 as const,
  },
  {
    key: "other",
    ar: "سبب آخر",
    en: "Another reason",
    hintAr: "اكتب التفاصيل في رسالتك بالأسفل.",
    hintEn: "Describe it in your message below.",
    mode: "view",
    hours: 24 as const,
  },
];

const HOUR_OPTIONS = [24, 48, 168] as const;

function hoursLabel(hours: number, ar: boolean): string {
  if (hours === 168) return ar ? "7 أيام" : "7 days";
  return ar ? `${hours} ساعة` : `${hours} hours`;
}

function reasonLabel(reason: string, ar: boolean): string {
  const found = REASONS.find((item) => item.key === reason);
  return found ? (ar ? found.ar : found.en) : reason;
}

function modeLabel(mode: string, ar: boolean): string {
  if (mode === "edit" || mode === "support_edit") return ar ? "عرض وتعديل" : "View & edit";
  return ar ? "عرض فقط" : "View only";
}

function formatDateTime(iso: string, ar: boolean): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(ar ? "ar-SA-u-nu-latn-ca-gregory" : "en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function formatRemaining(expiresAt: string, now: number, ar: boolean): string | null {
  const ms = new Date(expiresAt).getTime() - now;
  if (Number.isNaN(ms)) return null;
  if (ms <= 0) return ar ? "انتهت المدة" : "Expired";
  const totalMinutes = Math.floor(ms / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours >= 1) {
    return ar
      ? `متبقٍّ ${hours} ساعة${minutes ? ` و${minutes} دقيقة` : ""}`
      : `${hours}h ${minutes}m left`;
  }
  return ar ? `متبقٍّ ${Math.max(minutes, 1)} دقيقة` : `${Math.max(minutes, 1)}m left`;
}

export function SupportRequestButton({ lang, role }: { lang: Lang; role: SupportButtonRole }) {
  const ar = lang === "ar";
  const L = (arText: string, enText: string) => (ar ? arText : enText);
  const isSupport = role === "support_view" || role === "support_edit";

  const [open, setOpen] = useState(false);
  const [state, setState] = useState<SupportState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<"request" | "revoke" | "extend" | "exit" | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const [bannerExpanded, setBannerExpanded] = useState(false);
  const [sessionInfo, setSessionInfo] = useState<{ expiresAt: string | null; restaurantName: string } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const fetchedOnce = useRef(false);

  const [reason, setReason] = useState<SupportReason>("managed_setup");
  const [mode, setMode] = useState<SupportMode>("edit");
  const [hours, setHours] = useState<24 | 48 | 168>(48);
  const [extendHours, setExtendHours] = useState<24 | 48 | 168>(24);
  const [message, setMessage] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const result = await getMySupportState();
      if (result.ok) {
        setState(result.data);
        setLoadError(null);
      } else {
        setLoadError(result.error);
      }
    } catch {
      setLoadError(
        ar
          ? "تعذّر تحميل حالة الدعم. تحقق من الاتصال وحاول مجدداً."
          : "Could not load support status. Check your connection and retry.",
      );
    } finally {
      setLoading(false);
      fetchedOnce.current = true;
    }
  }, [ar]);

  useEffect(() => {
    if (!isSupport) void refresh();
  }, [isSupport, refresh]);

  useEffect(() => {
    if (!isSupport) return;
    let active = true;
    void getSupportSessionInfo()
      .then((result) => {
        if (active && result.ok) {
          setSessionInfo({ expiresAt: result.data.expiresAt, restaurantName: result.data.restaurantName });
        }
      })
      .catch(() => undefined);
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => { active = false; window.clearInterval(timer); };
  }, [isSupport]);

  useEffect(() => {
    if (!open) return;
    setActionError(null);
    setSuccess(null);
    setConfirmRevoke(false);
    void refresh();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, refresh]);

  useEffect(() => {
    if (!open || !state?.grant) return;
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, [open, state?.grant]);

  const pickReason = (next: SupportReason) => {
    setReason(next);
    const preset = REASONS.find((item) => item.key === next);
    if (preset) {
      setMode(preset.mode);
      setHours(preset.hours);
    }
  };

  const submitRequest = async () => {
    setBusy("request");
    setActionError(null);
    setSuccess(null);
    try {
      const result = await requestSupport({
        data: { reason, mode, hours, message: message.trim() },
      });
      if (!result.ok) {
        setActionError(result.error);
        return;
      }
      setMessage("");
      setSuccess(
        L(
          "تم إنشاء تصريح الدعم. سيتواصل معك فريق Menuun، ويمكنك إلغاء التصريح فوراً من هنا في أي وقت.",
          "Support permission created. The Menuun team will reach out; you can revoke it instantly from here at any time.",
        ),
      );
      await refresh();
    } catch {
      setActionError(
        L("تعذّر إرسال الطلب. حاول مرة أخرى.", "Could not send the request. Try again."),
      );
    } finally {
      setBusy(null);
    }
  };

  const submitRevoke = async (grantId: string) => {
    setBusy("revoke");
    setActionError(null);
    setSuccess(null);
    try {
      const result = await revokeSupport({ data: { grantId } });
      if (!result.ok) {
        setActionError(result.error);
        return;
      }
      setConfirmRevoke(false);
      setSuccess(
        L(
          "تم إلغاء التصريح فوراً. لم يعد لفريق الدعم أي وصول إلى مساحة عملك.",
          "Permission revoked instantly. Support no longer has any access to your workspace.",
        ),
      );
      await refresh();
    } catch {
      setActionError(
        L("تعذّر إلغاء التصريح. حاول مرة أخرى.", "Could not revoke the permission. Try again."),
      );
    } finally {
      setBusy(null);
    }
  };

  const submitExtend = async (grantId: string) => {
    setBusy("extend");
    setActionError(null);
    setSuccess(null);
    try {
      const result = await extendSupport({ data: { grantId, hours: extendHours } });
      if (!result.ok) {
        setActionError(result.error);
        return;
      }
      setSuccess(
        L(
          `تم تمديد التصريح بمقدار ${hoursLabel(extendHours, true)} إضافية.`,
          `Permission extended by ${hoursLabel(extendHours, false)} more.`,
        ),
      );
      await refresh();
    } catch {
      setActionError(
        L("تعذّر تمديد التصريح. حاول مرة أخرى.", "Could not extend the permission. Try again."),
      );
    } finally {
      setBusy(null);
    }
  };

  const exitSupport = async () => {
    setBusy("exit");
    setActionError(null);
    try {
      const result = await exitSupportSession();
      if (!result.ok) {
        setActionError(result.error);
        return;
      }
      window.location.reload();
    } catch {
      setActionError(
        L("تعذّر الخروج من وضع الدعم. حاول مرة أخرى.", "Could not exit support mode. Try again."),
      );
    } finally {
      setBusy(null);
    }
  };

  /* ---- Support session: slim in-flow bar (pushes content, never covers
     it), collapsible details, exit + remaining always visible. Explicit
     hex colours: theme tokens flip in dark mode and made the exit button
     black-on-black. #102A22 on #FFF8EC = 14.45:1 in both modes. ---- */
  if (isSupport) {
    const remainingLabel = sessionInfo?.expiresAt
      ? formatRemaining(sessionInfo.expiresAt, now, ar)
      : null;
    return (
      <div
        role="alert"
        data-support-banner
        className="sticky top-0 z-40 border-b border-[#0B1D17] bg-[#102A22] text-[#FFF8EC]"
      >
        <div className="flex min-h-11 w-full items-center gap-2 px-3 py-1 sm:px-4">
          <Headset className="size-4 shrink-0" aria-hidden />
          <p className="min-w-0 flex-1 truncate text-[13px] font-semibold leading-5">
            {L("وضع دعم Menuun", "Menuun support")} · {role === "support_edit" ? L("تعديل", "Edit") : L("عرض", "View")}
            {sessionInfo?.restaurantName ? <span className="hidden sm:inline">{` · ${sessionInfo.restaurantName}`}</span> : null}
            {remainingLabel ? (
              <span className="font-normal text-[#C9D6CF]"> · {remainingLabel}</span>
            ) : null}
          </p>
          <button
            type="button"
            aria-expanded={bannerExpanded}
            aria-label={L("تفاصيل وضع الدعم", "Support mode details")}
            onClick={() => setBannerExpanded((value) => !value)}
            className="grid size-9 shrink-0 place-items-center rounded-md text-[#FFF8EC] hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFF8EC]"
          >
            <ChevronDown
              className={`size-4 transition-transform ${bannerExpanded ? "rotate-180" : ""}`}
              aria-hidden
            />
          </button>
          <button
            type="button"
            disabled={busy === "exit"}
            onClick={() => void exitSupport()}
            className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-md bg-[#FFF8EC] px-3 text-[13px] font-bold text-[#102A22] transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFF8EC] disabled:pointer-events-none disabled:opacity-50"
          >
            {busy === "exit" ? (
              <LoaderCircle className="size-4 animate-spin" aria-hidden />
            ) : (
              <LogOut className="size-4" aria-hidden />
            )}
            <span className="hidden min-[480px]:inline">{L("الخروج من وضع الدعم", "Exit support mode")}</span>
            <span className="min-[480px]:hidden">{L("خروج", "Exit")}</span>
          </button>
        </div>
        {bannerExpanded ? (
          <p className="w-full px-3 pb-2.5 text-xs leading-5 text-[#C9D6CF] sm:px-4">
            {L(
              "أنت داخل حساب العميل بتصريح مؤقت منه. أرقام جوال عملاء الطلبات مقنّعة، ولا وصول إلى الفوترة أو إدارة الفريق أو حذف مساحة العمل. كل إجراء يُسجَّل في سجل تدقيق يراه العميل.",
              "You are inside the client's account under their temporary permission. Customer order phone numbers are masked; billing, team management and workspace deletion are out of reach. Every action is logged in an audit trail the client can see.",
            )}
          </p>
        ) : null}
        {actionError ? (
          <p role="alert" className="w-full px-3 pb-2 text-[13px] font-semibold text-[#FFB4A2] sm:px-4">
            {actionError}
          </p>
        ) : null}
      </div>
    );
  }

  /* ---- Owner flow: hide until known available + owner (keep on load error so retry is reachable) ---- */
  if (!fetchedOnce.current && !state) return null;
  if (state && (!state.available || !state.isOwner)) return null;

  const grant = state?.grant ?? null;
  const grantExpired = grant ? new Date(grant.expiresAt).getTime() <= now : false;
  const remaining = grant ? formatRemaining(grant.expiresAt, now, ar) : null;

  const assurances = [
    L(
      "لن نطلب كلمة مرورك أبداً — الدخول بتصريح مؤقت تمنحه أنت من هنا فقط.",
      "We will never ask for your password — access is only through the temporary permission you grant here.",
    ),
    L(
      "أرقام جوال عملاء الطلبات تظهر مقنّعة لفريق الدعم.",
      "Customer order phone numbers are masked for the support team.",
    ),
    L(
      "لا وصول لفريق الدعم إلى الفوترة أو إدارة الفريق أو حذف مساحة العمل.",
      "Support cannot reach billing, team management, or workspace deletion.",
    ),
    L(
      "يمكنك إلغاء التصريح فوراً في أي وقت، وينتهي تلقائياً عند انتهاء المدة.",
      "You can revoke instantly at any time, and it expires automatically when the duration ends.",
    ),
    L(
      "كل إجراء يقوم به فريق الدعم يُسجَّل في سجل تدقيق تراه هنا.",
      "Every support action is recorded in an audit log you can see here.",
    ),
  ];

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className="fixed end-4 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-40 inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-ink px-4 text-sm font-semibold text-paper shadow-xl transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:bottom-6"
      >
        <Headset className="size-5 shrink-0" aria-hidden />
        {L("اطلب مساعدة Menuun", "Request Menuun help")}
        {grant && !grantExpired ? (
          <span className="relative flex size-2.5 shrink-0" aria-hidden>
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-good opacity-60" />
            <span className="relative inline-flex size-2.5 rounded-full bg-good" />
          </span>
        ) : null}
        {grant && !grantExpired ? (
          <span className="sr-only">{L("(تصريح دعم نشط)", "(support permission active)")}</span>
        ) : null}
      </button>

      {open ? (
        <Sheet
          title={L("اطلب مساعدة Menuun", "Request Menuun help")}
          onClose={() => setOpen(false)}
        >
          <div className="grid gap-5 text-ink">
            {success ? (
              <p
                role="status"
                className="flex items-start gap-2 rounded-md border border-good/40 bg-sand/60 px-3 py-2.5 text-sm leading-6"
              >
                <Check className="mt-0.5 size-5 shrink-0 text-good" aria-hidden />
                {success}
              </p>
            ) : null}
            {actionError ? (
              <p
                role="alert"
                className="flex items-start gap-2 rounded-md border border-bad/40 bg-sand/60 px-3 py-2.5 text-sm leading-6 text-bad"
              >
                <TriangleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
                {actionError}
              </p>
            ) : null}

            {loading && !state ? (
              <div className="grid place-items-center gap-3 py-10 text-muted" role="status">
                <LoaderCircle className="size-6 animate-spin" aria-hidden />
                <p className="text-sm">{L("جارٍ تحميل حالة الدعم…", "Loading support status…")}</p>
              </div>
            ) : loadError && !state ? (
              <div className="grid place-items-center gap-3 py-8 text-center">
                <TriangleAlert className="size-6 text-bad" aria-hidden />
                <p className="max-w-sm text-sm leading-6 text-muted">{loadError}</p>
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  onClick={() => void refresh()}
                >
                  {L("إعادة المحاولة", "Retry")}
                </Button>
              </div>
            ) : state && !state.available ? (
              <p className="rounded-md border border-line bg-sand/50 px-3 py-3 text-sm leading-6 text-muted">
                {L(
                  "طلب مساعدة Menuun من داخل الاستوديو غير متاح حالياً. تواصل معنا عبر قنوات الدعم المعتادة وسنساعدك.",
                  "Requesting Menuun help from inside Studio is not available right now. Reach us through the usual support channels and we will help.",
                )}
              </p>
            ) : state && !state.isOwner ? (
              <p className="rounded-md border border-line bg-sand/50 px-3 py-3 text-sm leading-6 text-muted">
                {L(
                  "مالك مساحة العمل فقط يستطيع منح تصريح الدعم. اطلب من المالك فتح هذه الشاشة من حسابه.",
                  "Only the workspace owner can grant support permission. Ask the owner to open this screen from their account.",
                )}
              </p>
            ) : grant ? (
              /* ---- Active grant ---- */
              <div className="grid gap-4">
                <section
                  aria-label={L("حالة تصريح الدعم", "Support permission status")}
                  className="grid gap-3 rounded-lg border border-good/40 bg-sand/50 p-4"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex min-h-6 items-center rounded-full px-2.5 text-xs font-bold ${
                        grantExpired ? "bg-bad text-paper" : "bg-good text-paper"
                      }`}
                    >
                      {grantExpired
                        ? L("تصريح منتهٍ", "Expired permission")
                        : L("تصريح دعم نشط", "Active support permission")}
                    </span>
                    {remaining ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-muted">
                        <Clock3 className="size-4" aria-hidden />
                        {remaining}
                      </span>
                    ) : null}
                  </div>
                  <dl className="grid gap-2 text-sm leading-6">
                    <div className="flex flex-wrap gap-x-2">
                      <dt className="font-semibold">{L("السبب:", "Reason:")}</dt>
                      <dd>{reasonLabel(grant.reason, ar)}</dd>
                    </div>
                    <div className="flex flex-wrap gap-x-2">
                      <dt className="font-semibold">{L("نوع الوصول:", "Access:")}</dt>
                      <dd>{modeLabel(grant.mode, ar)}</dd>
                    </div>
                    <div className="flex flex-wrap gap-x-2">
                      <dt className="font-semibold">{L("مُنح في:", "Granted:")}</dt>
                      <dd>{formatDateTime(grant.createdAt, ar)}</dd>
                    </div>
                    <div className="flex flex-wrap gap-x-2">
                      <dt className="font-semibold">{L("ينتهي في:", "Expires:")}</dt>
                      <dd>{formatDateTime(grant.expiresAt, ar)}</dd>
                    </div>
                    <div className="flex flex-wrap gap-x-2">
                      <dt className="font-semibold">{L("دخول فريق الدعم:", "Support entry:")}</dt>
                      <dd>
                        {grant.enteredAt
                          ? formatDateTime(grant.enteredAt, ar)
                          : L("لم يدخل فريق Menuun بعد", "The Menuun team has not entered yet")}
                      </dd>
                    </div>
                  </dl>
                  <p className="text-xs leading-5 text-muted">
                    {L(
                      "أرقام جوال عملاء الطلبات مقنّعة أثناء الدعم، ولا وصول إلى الفوترة أو إدارة الفريق أو حذف مساحة العمل.",
                      "Customer order phone numbers stay masked during support, with no access to billing, team management, or workspace deletion.",
                    )}
                  </p>
                </section>

                {!grantExpired ? (
                  <fieldset className="grid gap-2">
                    <legend className="mb-1 text-sm font-semibold">
                      {L("تمديد التصريح", "Extend the permission")}
                    </legend>
                    <div className="flex flex-wrap items-center gap-2">
                      {HOUR_OPTIONS.map((option) => (
                        <label key={option} className="cursor-pointer">
                          <input
                            type="radio"
                            name="support-extend-hours"
                            className="peer sr-only"
                            checked={extendHours === option}
                            onChange={() => setExtendHours(option)}
                          />
                          <span className="inline-flex min-h-11 items-center rounded-full border border-line bg-paper px-4 text-sm font-medium peer-checked:border-accent peer-checked:bg-sand peer-focus-visible:ring-2 peer-focus-visible:ring-ring">
                            {`+${hoursLabel(option, ar)}`}
                          </span>
                        </label>
                      ))}
                      <Button
                        type="button"
                        variant="outline"
                        className="min-h-11"
                        disabled={busy !== null}
                        onClick={() => void submitExtend(grant.id)}
                      >
                        {busy === "extend" ? (
                          <LoaderCircle className="size-4 animate-spin" aria-hidden />
                        ) : null}
                        {L("تمديد", "Extend")}
                      </Button>
                    </div>
                  </fieldset>
                ) : null}

                {confirmRevoke ? (
                  <div className="grid gap-2 rounded-lg border border-bad/40 bg-sand/50 p-4">
                    <p className="text-sm leading-6">
                      {L(
                        "سيُقطع وصول فريق الدعم فوراً ولن يستطيع الدخول مجدداً إلا بتصريح جديد منك. تأكيد الإلغاء؟",
                        "Support access will be cut immediately and cannot resume without a new permission from you. Confirm revocation?",
                      )}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="danger"
                        className="min-h-11"
                        disabled={busy !== null}
                        onClick={() => void submitRevoke(grant.id)}
                      >
                        {busy === "revoke" ? (
                          <LoaderCircle className="size-4 animate-spin" aria-hidden />
                        ) : null}
                        {L("تأكيد الإلغاء الفوري", "Confirm instant revocation")}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        className="min-h-11"
                        disabled={busy !== null}
                        onClick={() => setConfirmRevoke(false)}
                      >
                        {L("تراجع", "Keep permission")}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <Button
                    type="button"
                    variant="danger"
                    className="min-h-11 w-full"
                    disabled={busy !== null}
                    onClick={() => setConfirmRevoke(true)}
                  >
                    {L("إلغاء التصريح فوراً", "Revoke permission instantly")}
                  </Button>
                )}
              </div>
            ) : (
              /* ---- Request form ---- */
              <form
                className="grid gap-5"
                onSubmit={(event) => {
                  event.preventDefault();
                  void submitRequest();
                }}
              >
                <p className="text-sm leading-6 text-muted">
                  {L(
                    "امنح فريق Menuun تصريحاً مؤقتاً للدخول إلى مساحة عملك ومساعدتك من الداخل — دون مشاركة كلمة مرورك مع أي أحد.",
                    "Grant the Menuun team temporary permission to enter your workspace and help from inside — without sharing your password with anyone.",
                  )}
                </p>

                <fieldset className="grid gap-2">
                  <legend className="mb-1 text-sm font-semibold">
                    {L("سبب طلب المساعدة", "Reason for help")}
                  </legend>
                  {REASONS.map((item) => (
                    <label key={item.key} className="cursor-pointer">
                      <input
                        type="radio"
                        name="support-reason"
                        className="peer sr-only"
                        checked={reason === item.key}
                        onChange={() => pickReason(item.key)}
                      />
                      <span className="grid min-h-11 gap-0.5 rounded-lg border border-line bg-paper px-3.5 py-2.5 peer-checked:border-accent peer-checked:bg-sand peer-focus-visible:ring-2 peer-focus-visible:ring-ring">
                        <span className="text-sm font-semibold leading-6">
                          {ar ? item.ar : item.en}
                        </span>
                        <span className="text-xs leading-5 text-muted">
                          {ar ? item.hintAr : item.hintEn}
                        </span>
                      </span>
                    </label>
                  ))}
                </fieldset>

                <fieldset className="grid gap-2">
                  <legend className="mb-1 text-sm font-semibold">
                    {L("نوع الوصول", "Access type")}
                  </legend>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      {
                        key: "view" as SupportMode,
                        title: L("عرض فقط", "View only"),
                        hint: L("يرى فريق الدعم دون أي تعديل", "Support can look, not change"),
                      },
                      {
                        key: "edit" as SupportMode,
                        title: L("عرض وتعديل", "View & edit"),
                        hint: L(
                          "يستطيع فريق الدعم التعديل عنك",
                          "Support can make changes for you",
                        ),
                      },
                    ].map((item) => (
                      <label key={item.key} className="cursor-pointer">
                        <input
                          type="radio"
                          name="support-mode"
                          className="peer sr-only"
                          checked={mode === item.key}
                          onChange={() => setMode(item.key)}
                        />
                        <span className="grid min-h-11 gap-0.5 rounded-lg border border-line bg-paper px-3.5 py-2.5 peer-checked:border-accent peer-checked:bg-sand peer-focus-visible:ring-2 peer-focus-visible:ring-ring">
                          <span className="text-sm font-semibold">{item.title}</span>
                          <span className="text-xs leading-5 text-muted">{item.hint}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                </fieldset>

                <fieldset className="grid gap-2">
                  <legend className="mb-1 text-sm font-semibold">
                    {L("مدة التصريح", "Permission duration")}
                  </legend>
                  <div className="flex flex-wrap gap-2">
                    {HOUR_OPTIONS.map((option) => (
                      <label key={option} className="cursor-pointer">
                        <input
                          type="radio"
                          name="support-hours"
                          className="peer sr-only"
                          checked={hours === option}
                          onChange={() => setHours(option)}
                        />
                        <span className="inline-flex min-h-11 items-center rounded-full border border-line bg-paper px-4 text-sm font-medium peer-checked:border-accent peer-checked:bg-sand peer-focus-visible:ring-2 peer-focus-visible:ring-ring">
                          {hoursLabel(option, ar)}
                        </span>
                      </label>
                    ))}
                  </div>
                  <p className="text-xs leading-5 text-muted">
                    {L(
                      "ينتهي التصريح تلقائياً بعد هذه المدة، ويمكنك إلغاؤه فوراً قبل ذلك في أي لحظة.",
                      "The permission expires automatically after this duration, and you can revoke it instantly before then.",
                    )}
                  </p>
                </fieldset>

                <label className="grid gap-1.5">
                  <span className="text-sm font-semibold">
                    {L(
                      "رسالتك لفريق Menuun (اختياري)",
                      "Your message to the Menuun team (optional)",
                    )}
                  </span>
                  <textarea
                    value={message}
                    onChange={(event) => setMessage(event.target.value)}
                    rows={3}
                    maxLength={1000}
                    placeholder={L(
                      "مثال: أرسلت لكم معلومات المنيو كاملة، أرجو بناءه عني…",
                      "e.g. I have sent you all my menu information, please build it for me…",
                    )}
                    className="min-h-24 w-full rounded-md border border-line bg-paper px-3 py-2.5 text-sm leading-6 text-ink placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </label>

                <section
                  aria-label={L("ضمانات الخصوصية", "Privacy assurances")}
                  className="grid gap-2 rounded-lg border border-line bg-sand/50 p-4"
                >
                  <p className="flex items-center gap-2 text-sm font-semibold">
                    <ShieldCheck className="size-5 shrink-0 text-good" aria-hidden />
                    {L("خصوصيتك محفوظة", "Your privacy is protected")}
                  </p>
                  <ul className="grid gap-1.5">
                    {assurances.map((line) => (
                      <li
                        key={line}
                        className="flex items-start gap-2 text-sm leading-6 text-ink-soft"
                      >
                        <Check className="mt-1 size-4 shrink-0 text-good" aria-hidden />
                        {line}
                      </li>
                    ))}
                  </ul>
                </section>

                <Button
                  type="submit"
                  size="lg"
                  className="min-h-11 w-full"
                  disabled={busy !== null}
                >
                  {busy === "request" ? (
                    <LoaderCircle className="size-4 animate-spin" aria-hidden />
                  ) : null}
                  {busy === "request"
                    ? L("جارٍ إنشاء التصريح…", "Creating permission…")
                    : L("منح التصريح وطلب المساعدة", "Grant permission & request help")}
                </Button>
              </form>
            )}

            {state && state.audit.length > 0 ? (
              <section
                aria-label={L("سجل تدقيق الدعم", "Support audit log")}
                className="grid gap-2"
              >
                <h3 className="flex items-center gap-2 text-sm font-semibold">
                  <History className="size-4 shrink-0" aria-hidden />
                  {L("سجل تدقيق الدعم", "Support audit log")}
                </h3>
                <ul className="grid max-h-56 gap-0 overflow-auto rounded-lg border border-line">
                  {state.audit.map((entry) => (
                    <li
                      key={entry.id}
                      className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 border-b border-line px-3.5 py-2.5 last:border-b-0"
                    >
                      <span className="min-w-0 text-sm leading-6">{entry.label}</span>
                      <time className="shrink-0 text-xs text-muted" dateTime={entry.createdAt}>
                        {formatDateTime(entry.createdAt, ar)}
                      </time>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>
        </Sheet>
      ) : null}
    </>
  );
}
