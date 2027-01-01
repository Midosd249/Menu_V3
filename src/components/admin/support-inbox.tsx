import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Clock3,
  Eye,
  LifeBuoy,
  LogIn,
  MessageCircle,
  PencilLine,
  RefreshCw,
  ShieldOff,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  SectionHeader,
  StatusBadge,
} from "@/components/internal-design-system";
import { cn } from "@/lib/utils";
import { normalizePhoneDigits } from "@/lib/menu/public-actions";
import { enterSupport, listSupportGrants, revokeSupportAsAdmin } from "@/lib/menu/support";

type SupportGrant = Extract<
  Awaited<ReturnType<typeof listSupportGrants>>,
  { ok: true }
>["data"]["grants"][number];

const REASON_LABELS: Record<string, string> = {
  managed_setup: "إعداد المنيو كاملاً عن العميل",
  fix: "إصلاح مشكلة",
  training: "تدريب على الاستخدام",
  complaint: "شكوى",
  other: "أخرى",
};

const MODE_LABELS: Record<string, string> = {
  view: "عرض فقط",
  edit: "عرض وتعديل",
};

function fmtDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return value;
  const day = new Intl.DateTimeFormat("ar-SA-u-nu-latn-ca-gregory", {
    dateStyle: "medium",
    timeZone: "Asia/Riyadh",
  }).format(date);
  const time = new Intl.DateTimeFormat("ar-SA-u-nu-latn", {
    timeStyle: "short",
    timeZone: "Asia/Riyadh",
  }).format(date);
  return `${day} · ${time}`;
}

function unitLabel(count: number, forms: readonly [string, string, string, string]): string {
  if (count === 1) return forms[0];
  if (count === 2) return forms[1];
  if (count >= 3 && count <= 10) return `${count} ${forms[2]}`;
  return `${count} ${forms[3]}`;
}

/** «ينتهي بعد ساعتين» / «انتهى قبل 3 أيام» relative to `now`. */
function relativeExpiry(expiresAt: string, now: number): string {
  const target = new Date(expiresAt).getTime();
  if (!Number.isFinite(target)) return "";
  const diffMs = target - now;
  const absMinutes = Math.round(Math.abs(diffMs) / 60000);
  let span: string;
  if (absMinutes < 1) span = "أقل من دقيقة";
  else if (absMinutes < 60) span = unitLabel(absMinutes, ["دقيقة", "دقيقتين", "دقائق", "دقيقة"]);
  else if (absMinutes < 48 * 60)
    span = unitLabel(Math.round(absMinutes / 60), ["ساعة", "ساعتين", "ساعات", "ساعة"]);
  else span = unitLabel(Math.round(absMinutes / 1440), ["يوم", "يومين", "أيام", "يوماً"]);
  return diffMs >= 0 ? `ينتهي بعد ${span}` : `انتهى قبل ${span}`;
}

function supportWhatsAppMessage(grant: SupportGrant): string {
  const owner = grant.ownerName?.trim();
  const restaurant = grant.restaurantName?.trim() || "مطعمكم";
  const greeting = owner ? `مرحباً ${owner}، معك فريق دعم Menuun.` : "مرحباً، معك فريق دعم Menuun.";
  const expiryNote = grant.active
    ? ` صلاحية دخولنا إلى حساب «${restaurant}» سارية حتى ${fmtDate(grant.expiresAt)}، ويمكنك إلغاؤها في أي وقت من حسابك.`
    : "";
  switch (grant.reason) {
    case "managed_setup":
      return (
        `${greeting} وصلنا طلبك أن نُعدّ منيو «${restaurant}» كاملاً عنك، ويسعدنا ذلك.` +
        ` لنبدأ نحتاج المعلومات كاملة هنا في واتساب: أسماء الأصناف وأسعارها ووصفها، تصنيفات المنيو، صور الأصناف والشعار إن وجدت، وبيانات المطعم (الاسم، المدينة، رقم التواصل، ساعات العمل، وروابط التواصل الاجتماعي).` +
        ` أرسلها كاملة وسنبدأ الإعداد فور اكتمالها، ثم نرسل لك رابط المنيو لمراجعته قبل النشر.${expiryNote}`
      );
    case "fix":
      return (
        `${greeting} وصلنا طلب إصلاح مشكلة في حساب «${restaurant}»، وسنراجعها من جهتنا.` +
        ` إن أمكن أرسل لنا وصفاً أدق للمشكلة أو لقطة شاشة توضحها، وسنعلمك هنا فور إصلاحها.${expiryNote}`
      );
    case "training":
      return (
        `${greeting} وصلنا طلبك التدريب على استخدام Menuun لحساب «${restaurant}».` +
        ` ما الوقت المناسب لك لجلسة قصيرة نشرح فيها الأساسيات؟ وما أهم ما تريد تعلّمه: إضافة الأصناف، تعديل الأسعار، استقبال الطلبات، أم شيء آخر؟${expiryNote}`
      );
    case "complaint":
      return (
        `${greeting} نأسف لتجربتك، ووصلتنا شكواك بخصوص «${restaurant}» ونأخذها بجدية.` +
        ` سنراجع ما حدث ونعود إليك هنا بالنتيجة، وإن كانت لديك تفاصيل إضافية تود إضافتها فأرسلها لنا.${expiryNote}`
      );
    default:
      return (
        `${greeting} وصلنا طلب الدعم الخاص بحساب «${restaurant}».` +
        ` كيف نساعدك بالضبط؟ اكتب لنا ما تحتاجه وسنتابعه معك هنا.${expiryNote}`
      );
  }
}

function supportWhatsAppUrl(grant: SupportGrant): string | null {
  const digits = normalizePhoneDigits(grant.ownerPhone ?? "", "SA");
  if (!digits) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(supportWhatsAppMessage(grant))}`;
}

export function SupportInbox() {
  const [available, setAvailable] = useState<boolean | null>(null);
  const [grants, setGrants] = useState<SupportGrant[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async (initial: boolean) => {
    if (initial) setLoading(true);
    else setRefreshing(true);
    try {
      const result = await listSupportGrants();
      if (!result.ok) {
        setError(result.error);
      } else {
        setError("");
        setAvailable(result.data.available);
        setGrants(result.data.grants);
      }
    } catch {
      setError("تعذر تحميل طلبات الدعم. تحقق من الاتصال وحاول مجدداً.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load(true);
  }, [load]);

  // Keep «ينتهي بعد …» honest without refetching.
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const { live, ended, notEnteredCount } = useMemo(() => {
    const byTime = (value: string | null | undefined) => {
      const time = value ? new Date(value).getTime() : NaN;
      return Number.isFinite(time) ? time : 0;
    };
    const liveGrants = grants
      .filter((grant) => grant.active)
      .sort((a, b) => byTime(a.expiresAt) - byTime(b.expiresAt));
    const endedGrants = grants
      .filter((grant) => !grant.active)
      .sort((a, b) => byTime(b.createdAt) - byTime(a.createdAt));
    return {
      live: liveGrants,
      ended: endedGrants,
      notEnteredCount: liveGrants.filter((grant) => !grant.enteredAt).length,
    };
  }, [grants]);

  async function enter(grant: SupportGrant) {
    setBusyId(grant.id);
    setActionError("");
    try {
      const result = await enterSupport({ data: { grantId: grant.id } });
      if (!result.ok) {
        setActionError(result.error);
        setBusyId(null);
        return;
      }
      // Full navigation so Studio loads under the support session.
      window.location.assign("/studio");
    } catch {
      setActionError("تعذر الدخول إلى حساب العميل. حاول مجدداً.");
      setBusyId(null);
    }
  }

  async function revoke(grant: SupportGrant) {
    const name = grant.restaurantName?.trim() || "هذا المطعم";
    if (
      !window.confirm(
        `إلغاء صلاحية الدعم لحساب «${name}»؟\nلن تتمكن من الدخول إلى حسابه بعد الإلغاء، وسيحتاج العميل إلى طلب جديد إن احتاج مساعدة أخرى.`,
      )
    )
      return;
    setBusyId(grant.id);
    setActionError("");
    try {
      const result = await revokeSupportAsAdmin({
        data: { grantId: grant.id },
      });
      if (!result.ok) setActionError(result.error);
      else await load(false);
    } catch {
      setActionError("تعذر إلغاء صلاحية الدعم. حاول مجدداً.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section
      dir="rtl"
      lang="ar"
      aria-label="صندوق طلبات الدعم"
      className="rounded-2xl border border-line bg-paper p-4 text-ink"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <SectionHeader
          title="صندوق طلبات الدعم"
          description="طلبات منحك فيها العملاء صلاحية دخول مؤقتة إلى حساباتهم للمساعدة. الدخول بضغطة واحدة، وروابط واتساب تفتح رسالة جاهزة بحسب سبب الطلب — لا يُرسل شيء تلقائياً."
        />
        <Button
          variant="outline"
          className="min-h-11 shrink-0"
          disabled={loading || refreshing}
          onClick={() => void load(false)}
        >
          <RefreshCw className={cn("size-4", refreshing && "animate-spin")} aria-hidden />
          تحديث
        </Button>
      </div>

      {actionError ? (
        <div
          role="alert"
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-bad/30 bg-bad/5 px-4 py-3 text-sm text-ink"
        >
          <span>{actionError}</span>
          <Button variant="ghost" className="min-h-11" onClick={() => setActionError("")}>
            إغلاق
          </Button>
        </div>
      ) : null}

      {loading ? (
        <div className="mt-4">
          <LoadingState label="جارٍ تحميل طلبات الدعم…" />
        </div>
      ) : error ? (
        <div className="mt-4">
          <ErrorState
            title="تعذر تحميل طلبات الدعم"
            message={error}
            action={
              <Button variant="outline" className="min-h-11" onClick={() => void load(true)}>
                إعادة المحاولة
              </Button>
            }
          />
        </div>
      ) : available === false ? (
        <div className="mt-4">
          <EmptyState
            title="صندوق الدعم غير متاح بعد"
            body="ميزة طلبات الدعم لم تُفعَّل على قاعدة البيانات بعد. ستظهر هنا طلبات العملاء فور تطبيق هجرة قاعدة البيانات الخاصة بها، ولا حاجة لأي إجراء من العملاء حتى ذلك الحين."
            action={
              <Button
                variant="outline"
                className="min-h-11"
                disabled={refreshing}
                onClick={() => void load(false)}
              >
                التحقق مجدداً
              </Button>
            }
          />
        </div>
      ) : grants.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            title="لا توجد طلبات دعم بعد"
            body="عندما يطلب عميل مساعدتك ويمنحك صلاحية دخول مؤقتة إلى حسابه، سيظهر طلبه هنا لتتمكن من الدخول والمتابعة معه عبر واتساب."
          />
        </div>
      ) : (
        <div className="mt-4 grid gap-6">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold text-ink">
                طلبات حيّة ({live.length.toLocaleString("ar-SA-u-nu-latn")})
              </h3>
              {notEnteredCount > 0 ? (
                <StatusBadge status="warning">
                  لم تدخل بعد: {notEnteredCount.toLocaleString("ar-SA-u-nu-latn")}
                </StatusBadge>
              ) : live.length > 0 ? (
                <StatusBadge status="success">دخلت كل الطلبات الحيّة</StatusBadge>
              ) : null}
            </div>
            {live.length === 0 ? (
              <p className="mt-3 rounded-xl border border-dashed border-line p-4 text-sm text-muted">
                لا توجد طلبات حيّة الآن — كل الصلاحيات السابقة منتهية أو ملغاة.
              </p>
            ) : (
              <div className="mt-3 grid gap-3">
                {live.map((grant) => (
                  <GrantCard
                    key={grant.id}
                    grant={grant}
                    now={now}
                    busy={busyId === grant.id}
                    anyBusy={busyId !== null}
                    onEnter={() => void enter(grant)}
                    onRevoke={() => void revoke(grant)}
                  />
                ))}
              </div>
            )}
          </div>

          {ended.length > 0 ? (
            <div>
              <h3 className="text-sm font-semibold text-ink">
                طلبات منتهية ({ended.length.toLocaleString("ar-SA-u-nu-latn")})
              </h3>
              <div className="mt-3 grid gap-3">
                {ended.map((grant) => (
                  <GrantCard
                    key={grant.id}
                    grant={grant}
                    now={now}
                    busy={false}
                    anyBusy={busyId !== null}
                    onEnter={() => void enter(grant)}
                    onRevoke={() => void revoke(grant)}
                  />
                ))}
              </div>
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}

function GrantCard({
  grant,
  now,
  busy,
  anyBusy,
  onEnter,
  onRevoke,
}: {
  grant: SupportGrant;
  now: number;
  busy: boolean;
  anyBusy: boolean;
  onEnter: () => void;
  onRevoke: () => void;
}) {
  const whatsappUrl = supportWhatsAppUrl(grant);
  const reasonLabel = grant.reasonLabel?.trim() || REASON_LABELS[grant.reason] || grant.reason;
  const modeLabel = MODE_LABELS[grant.mode] ?? grant.mode;
  const expiresSoon =
    grant.active && new Date(grant.expiresAt).getTime() - now < 2 * 60 * 60 * 1000;

  return (
    <article
      className={cn(
        "grid gap-3 rounded-2xl border border-line bg-paper p-4",
        !grant.active && "bg-sand/30 opacity-80",
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h4 className="flex items-center gap-2 font-semibold text-ink">
            <LifeBuoy className="size-4 shrink-0 text-accent" aria-hidden />
            <span className="break-words">{grant.restaurantName?.trim() || "مطعم بدون اسم"}</span>
          </h4>
          <p className="mt-1 text-sm text-muted">
            {grant.ownerName?.trim() || "مالك الحساب"}
            {grant.ownerPhone?.trim() ? (
              <>
                {" · "}
                <span dir="ltr" className="tabular-nums">
                  {grant.ownerPhone.trim()}
                </span>
              </>
            ) : (
              " · لا يوجد رقم جوال"
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <StatusBadge status={grant.active ? "success" : "neutral"}>
            {grant.active ? "حيّ" : grant.revokedAt ? "ملغى" : "منتهي"}
          </StatusBadge>
          <StatusBadge status="info">{reasonLabel}</StatusBadge>
          <StatusBadge status="neutral">
            {grant.mode === "edit" ? (
              <PencilLine className="me-1 size-3.5" aria-hidden />
            ) : (
              <Eye className="me-1 size-3.5" aria-hidden />
            )}
            {modeLabel}
          </StatusBadge>
        </div>
      </div>

      {grant.message?.trim() ? (
        <blockquote className="whitespace-pre-wrap break-words rounded-xl border border-line bg-sand/40 px-3 py-2.5 text-sm leading-6 text-ink-soft">
          {grant.message.trim()}
        </blockquote>
      ) : null}

      <dl className="grid gap-1.5 text-sm leading-6 text-muted sm:grid-cols-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <Clock3 className="size-4 shrink-0" aria-hidden />
          {grant.active ? (
            <span className={cn(expiresSoon && "font-semibold text-warn")}>
              {relativeExpiry(grant.expiresAt, now)}
              {expiresSoon ? " — ينتهي قريباً" : ""} · حتى {fmtDate(grant.expiresAt)}
            </span>
          ) : grant.revokedAt ? (
            <span>أُلغي في {fmtDate(grant.revokedAt)}</span>
          ) : (
            <span>
              {relativeExpiry(grant.expiresAt, now)} · {fmtDate(grant.expiresAt)}
            </span>
          )}
        </div>
        <div>
          {grant.enteredAt ? (
            <span>دخلتَ الحساب في {fmtDate(grant.enteredAt)}</span>
          ) : grant.active ? (
            <span className="font-semibold text-warn">لم تدخل بعد</span>
          ) : (
            <span>لم تدخل الحساب أبداً</span>
          )}
        </div>
        <div>وصل الطلب في {fmtDate(grant.createdAt)}</div>
      </dl>

      <div className="flex flex-wrap gap-2">
        {grant.active ? (
          <>
            <Button className="min-h-11 flex-1 sm:flex-none" disabled={anyBusy} onClick={onEnter}>
              <LogIn className="size-4" aria-hidden />
              {busy ? "جارٍ الدخول…" : "دخول حساب العميل"}
            </Button>
            <Button variant="outline" className="min-h-11" disabled={anyBusy} onClick={onRevoke}>
              <ShieldOff className="size-4" aria-hidden />
              إلغاء الصلاحية
            </Button>
          </>
        ) : null}
        {whatsappUrl ? (
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noreferrer"
            aria-label={`مراسلة ${grant.ownerName?.trim() || "مالك الحساب"} عبر واتساب برسالة جاهزة عن ${reasonLabel}`}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-line px-4 text-sm font-medium text-ink transition-colors hover:bg-sand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <MessageCircle className="size-4" aria-hidden />
            واتساب برسالة جاهزة
          </a>
        ) : (
          <span className="inline-flex min-h-11 items-center rounded-md border border-dashed border-line px-4 text-sm text-muted">
            واتساب غير متاح — لا يوجد رقم جوال
          </span>
        )}
      </div>
    </article>
  );
}

export default SupportInbox;
