import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Flash, Sheet } from "@/components/state-panel";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { useLang } from "@/lib/lang";
import { copy, t } from "@/lib/menu/i18n";
import { updateTenant } from "@/lib/menu/owner";
import { updateGuestRelationshipSettings } from "@/lib/menu/guest-relationships";
import { authClient } from "@/lib/auth/client";
import { useStudio, useStudioFlash } from "@/lib/menu/studio";
import { deriveMenuCompletion } from "@/lib/menu/completion";
import { ShareMenuButton } from "@/components/share-menu-button";

export const Route = createFileRoute("/studio/settings")({ component: SettingsPage });



function AccountSecurity({ lang }: { lang: "ar" | "en" }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [confirmClosure, setConfirmClosure] = useState(false);

  function requestClosure(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setConfirmClosure(true);
  }

  async function confirmClosureNow() {
    setConfirmClosure(false);
    setBusy(true); setError(""); setMessage("");
    try {
      const result = await authClient.deleteUser({ callbackURL: "/login?mode=signup" });
      if (result.error) throw new Error(result.error.message ?? "Unable to process the request.");
      setMessage(lang === "ar" ? "تم إرسال رسالة تأكيد إلى بريدك الإلكتروني. اتبع الرابط لإكمال العملية." : "A confirmation email was sent. Follow the link to complete the process.");
    } catch (err) {
      setError(err instanceof Error ? err.message : (lang === "ar" ? "تعذر بدء العملية." : "Unable to start the request."));
    } finally { setBusy(false); }
  }

  return <section className="grid gap-3 rounded-xl border border-bad/30 p-5">
    <h2 className="font-medium">{lang === "ar" ? "أمان الحساب" : "Account security"}</h2>
    <p className="text-sm leading-6 text-muted">{lang === "ar" ? "يمكن للحسابات غير المرتبطة بمساحة مطعم طلب حذف الحساب نهائيًا. الحساب المرتبط بمطعم يحتاج أولًا إلى نقل أو إغلاق مساحة العمل." : "Accounts without a restaurant workspace can request permanent account deletion. Restaurant-linked accounts must first transfer or close the workspace."}</p>
    <form className="grid gap-3" onSubmit={requestClosure}>
      <Field label={lang === "ar" ? "كلمة المرور (إن كانت لديك)" : "Password (if you have one)"}><Input name="password" type="password" autoComplete="current-password" /></Field>
      {message ? <p className="text-sm text-ink-soft" role="status">{message}</p> : null}
      {error ? <p className="text-sm text-bad" role="alert">{error}</p> : null}
      <Button type="submit" disabled={busy} variant="outline" className="min-h-11">{busy ? (lang === "ar" ? "جارٍ المعالجة…" : "Processing…") : (lang === "ar" ? "حذف الحساب" : "Delete account")}</Button>
    </form>
    {confirmClosure ? <Sheet title={lang === "ar" ? "حذف الحساب نهائياً؟" : "Delete account permanently?"} onClose={() => setConfirmClosure(false)}><div className="grid gap-4"><p className="text-sm leading-6 text-muted">{lang === "ar" ? "سيتم بدء حذف حسابك بشكل نهائي وإرسال رسالة تأكيد إلى بريدك الإلكتروني. لا يمكن التراجع بعد إكمال العملية من الرابط." : "Permanent account deletion will start and a confirmation email will be sent. It cannot be undone after completing the process from the link."}</p><div className="flex flex-wrap gap-2"><Button type="button" variant="danger" className="min-h-11" disabled={busy} onClick={() => void confirmClosureNow()}>{lang === "ar" ? "بدء حذف الحساب" : "Start account deletion"}</Button><Button type="button" variant="outline" className="min-h-11" onClick={() => setConfirmClosure(false)}>{lang === "ar" ? "إلغاء" : "Cancel"}</Button></div></div></Sheet> : null}
  </section>;
}


function GuestRelationshipSettings({ lang }: { lang: "ar" | "en" }) {
  const { snapshot, reload } = useStudio();
  const [busy, setBusy] = useState<"ratings" | "loyalty" | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const ratingsEnabled = snapshot.tenant.ratingsEnabled !== false;
  const loyaltyEnabled = snapshot.tenant.loyaltyEnabled === true;
  const canEdit = snapshot.role === "owner" || snapshot.role === "admin";

  async function toggle(kind: "ratings" | "loyalty", next: boolean) {
    if (busy) return;
    setBusy(kind); setError(""); setMessage("");
    try {
      const result = await updateGuestRelationshipSettings({
        data: kind === "ratings" ? { ratingsEnabled: next } : { loyaltyEnabled: next },
      });
      if (!result.ok) { setError(result.error); return; }
      setMessage(lang === "ar" ? "تم حفظ الإعداد." : "Setting saved.");
      await reload();
    } catch {
      setError(lang === "ar" ? "تعذر حفظ الإعداد." : "The setting could not be saved.");
    } finally { setBusy(null); }
  }

  const rows = [
    {
      kind: "ratings" as const,
      enabled: ratingsEnabled,
      title: lang === "ar" ? "تقييمات الضيوف" : "Guest ratings",
      body: lang === "ar"
        ? "بعد الطلب يستطيع الضيف تقييم تجربته مرة واحدة بالنجوم مع تعليق اختياري. ترى المتوسط والعدد والتعليقات في صفحة العملاء. لا تُعرض التقييمات للضيوف في المنيو."
        : "After ordering, a guest can rate their experience once with stars and an optional comment. You see the average, count and comments on the Customers page. Ratings are not shown to guests in the menu.",
    },
    {
      kind: "loyalty" as const,
      enabled: loyaltyEnabled,
      title: lang === "ar" ? "أختام الولاء" : "Loyalty stamps",
      body: lang === "ar"
        ? "عند تفعيلها يُسجَّل ختم واحد لكل طلب مكتمل برقم جوال الضيف، وتظهر الأختام في صفحة العملاء فقط. لا يراها الضيف ولا توجد مكافأة تلقائية بعد — أي استبدال يكون بقرارك اليدوي."
        : "When enabled, one stamp is recorded per completed order against the guest's phone number, visible only on the Customers page. Guests do not see stamps and no automatic reward exists yet — any redemption is your manual decision.",
    },
  ];

  return <section className="grid gap-3 rounded-xl border border-line p-5">
    <h2 className="font-medium">{lang === "ar" ? "التقييمات والولاء" : "Ratings & loyalty"}</h2>
    {rows.map((row) => (
      <div key={row.kind} className="flex items-start justify-between gap-4 rounded-lg border border-line p-4">
        <div className="grid gap-1">
          <p className="text-sm font-medium text-ink">{row.title}</p>
          <p className="text-sm leading-6 text-muted">{row.body}</p>
          <p className="text-xs text-muted">{row.enabled ? (lang === "ar" ? "مفعّلة حالياً" : "Currently on") : (lang === "ar" ? "موقوفة حالياً" : "Currently off")}</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={row.enabled}
          aria-label={row.title}
          disabled={!canEdit || busy !== null}
          onClick={() => void toggle(row.kind, !row.enabled)}
          className={`relative h-8 w-14 shrink-0 rounded-full transition disabled:opacity-50 ${row.enabled ? "bg-accent" : "bg-sand"}`}
        >
          <span aria-hidden="true" className={`absolute top-1 size-6 rounded-full bg-paper shadow transition-all ${row.enabled ? "inset-inline-end-1" : "inset-inline-start-1"}`} style={row.enabled ? { insetInlineEnd: 4 } : { insetInlineStart: 4 }} />
        </button>
      </div>
    ))}
    {!canEdit ? <p className="text-sm text-muted">{lang === "ar" ? "تغيير هذه الإعدادات للمالك والمسؤول فقط." : "Only the owner or an admin can change these settings."}</p> : null}
    {message ? <p className="text-sm text-good" role="status">{message}</p> : null}
    {error ? <p className="text-sm text-bad" role="alert">{error}</p> : null}
  </section>;
}

function SettingsPage() {
  const { lang } = useLang();
  const { snapshot } = useStudio();
  const flash = useStudioFlash();
  const tenant = snapshot.tenant;
  const publicHref = `/m/${tenant.slug}${snapshot.branches[0] ? `/${snapshot.branches[0].slug}` : ""}`;
  const completion = deriveMenuCompletion(snapshot);
  const [copied, setCopied] = useState(false);
  const [justPublished, setJustPublished] = useState(false);
  const [confirmUnpublish, setConfirmUnpublish] = useState(false);
  const absolutePublicUrl = typeof window !== "undefined" ? `${window.location.origin}${publicHref}` : publicHref;

  return (
    <div className="mx-auto grid max-w-2xl gap-6">
      <div>
        <h1 className="font-display text-2xl font-semibold">{t(copy.nav.settings, lang)}</h1>
        <p className="text-sm text-muted">
          {tenant.isPublished ? t(copy.state.published, lang) : t(copy.state.draft, lang)}
        </p>
      </div>

      {/* Batch B: حسابك hub — one door on mobile to branches, team, plan and publishing. */}
      <nav aria-label={lang === "ar" ? "أقسام حسابك" : "Your account sections"} className="grid gap-2">
        {[
          { to: "/studio/branches", label: lang === "ar" ? "الفروع وساعات العمل" : "Branches & hours" },
          { to: "/studio/team", label: lang === "ar" ? "الفريق والصلاحيات" : "Team & permissions" },
          { to: "/studio/billing", label: lang === "ar" ? "الخطة والفوترة" : "Plan & billing" },
        ].map((item) => (
          <Link key={item.to} to={item.to as never} className="flex min-h-11 items-center justify-between rounded-xl border border-line bg-paper px-4 text-sm font-medium text-ink hover:bg-sand">
            {item.label}<span aria-hidden="true" className="text-muted">{lang === "ar" ? "‹" : "›"}</span>
          </Link>
        ))}
        <a href="#publishing" className="flex min-h-11 items-center justify-between rounded-xl border border-line bg-paper px-4 text-sm font-medium text-ink hover:bg-sand">
          {lang === "ar" ? "النشر والرابط العام" : "Publishing & public link"}<span aria-hidden="true" className="text-muted">{lang === "ar" ? "‹" : "›"}</span>
        </a>
      </nav>

      <section id="publishing" className="grid scroll-mt-6 gap-3 rounded-xl border border-line p-5">
        <h2 className="font-medium">{lang === "ar" ? "النشر" : "Publishing"}</h2>
        <p className="text-sm text-ink-soft">
          {tenant.isPublished
            ? lang === "ar"
              ? "المنيو ظاهر للضيوف عبر الرابط ورمز QR."
              : "Guests can open this menu from the link and QR."
            : lang === "ar"
              ? "المسودة غير مرئية للضيوف. انشر عندما تكون جاهزاً."
              : "Drafts are hidden from guests. Publish when you are ready."}
        </p>
        {!tenant.isPublished ? (
          <p className="text-sm leading-6 text-muted">
            {(() => {
              if (!completion.publishReady) {
                return lang === "ar"
                  ? "للنشر تحتاج تصنيفاً واحداً وصنفاً متاحاً واحداً على الأقل. أسرع طريق: صوّر منيوك الحالي من صفحة الاستيراد."
                  : "Publishing needs at least one category and one available item. Fastest path: photograph your current menu from the import page.";
              }
              return lang === "ar"
                ? `لديك ${completion.availableProductCount} صنفاً متاحاً. يمكنك النشر الآن؛ ننصح بالبدء بـ${completion.suggestedItems} أصناف على الأقل وإكمال الباقي لاحقاً دون إعادة طباعة QR.`
                : `You have ${completion.availableProductCount} available items. You can publish now; we suggest starting with at least ${completion.suggestedItems} items and adding the rest later without reprinting QR.`;
            })()}
          </p>
        ) : null}
        <Flash error={flash.error} ok={flash.ok} />
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant={tenant.isPublished ? "outline" : "default"}
            disabled={flash.busy || (!tenant.isPublished && !completion.publishReady)}
            aria-describedby={!tenant.isPublished && !completion.publishReady ? "publish-blocked-hint" : undefined}
            onClick={() => {
              if (tenant.isPublished) { setConfirmUnpublish(true); return; }
              void flash.run(() => updateTenant({ data: { isPublished: true } })).then((ok) => {
                if (ok) setJustPublished(true);
              });
            }}
          >
            {tenant.isPublished ? t(copy.studio.unpublish, lang) : t(copy.studio.publish, lang)}
          </Button>
          <Button asChild variant="outline">
            <Link to="/studio/preview">{t(copy.studio.previewDraft, lang)}</Link>
          </Button>
          {tenant.isPublished ? (
            <Button asChild variant="outline">
              <a href={publicHref}>{t(copy.studio.openMenu, lang)}</a>
            </Button>
          ) : null}
          {tenant.isPublished ? (
            <ShareMenuButton
              lang={lang}
              variant="button"
              url={absolutePublicUrl}
              restaurantName={lang === "ar" ? tenant.nameAr : tenant.nameEn || tenant.nameAr}
              branchName={snapshot.branches[0] ? (lang === "ar" ? snapshot.branches[0].nameAr : snapshot.branches[0].nameEn || snapshot.branches[0].nameAr) : undefined}
            />
          ) : null}
        </div>
        {justPublished && tenant.isPublished ? (
          <div role="status" className="grid gap-2 rounded-xl border border-good/30 bg-good/10 p-4">
            <p className="font-medium">{lang === "ar" ? "تم نشر منيوك 🎉 شاركه الآن مع زبائنك" : "Your menu is published 🎉 Share it with your customers now"}</p>
            <p className="text-sm text-ink-soft" dir="ltr">{absolutePublicUrl}</p>
            <div className="flex flex-wrap gap-2">
              <ShareMenuButton
                lang={lang}
                variant="button"
                url={absolutePublicUrl}
                restaurantName={lang === "ar" ? tenant.nameAr : tenant.nameEn || tenant.nameAr}
                branchName={snapshot.branches[0] ? (lang === "ar" ? snapshot.branches[0].nameAr : snapshot.branches[0].nameEn || snapshot.branches[0].nameAr) : undefined}
              />
              <Button type="button" variant="outline" onClick={() => { void navigator.clipboard?.writeText(absolutePublicUrl).then(() => setCopied(true)).catch(() => setCopied(false)); }}>
                {copied ? (lang === "ar" ? "تم النسخ" : "Copied") : lang === "ar" ? "نسخ الرابط" : "Copy link"}
              </Button>
            </div>
          </div>
        ) : null}
        {confirmUnpublish ? <Sheet title={lang === "ar" ? `إلغاء نشر ${tenant.nameAr}؟` : `Unpublish ${tenant.nameEn || tenant.nameAr}?`} onClose={() => setConfirmUnpublish(false)}><div className="grid gap-4"><p className="text-sm leading-6 text-muted">{lang === "ar" ? "سيختفي المنيو عن الضيوف فوراً ولن تعمل روابط QR المطبوعة حتى تعيد النشر. بيانات القائمة والأصناف تبقى محفوظة." : "Guests will no longer see the menu and printed QR links will stop working until you republish. Your menu data and items stay saved."}</p><div className="flex flex-wrap gap-2"><Button type="button" variant="danger" className="min-h-11" disabled={flash.busy} onClick={() => { setConfirmUnpublish(false); void flash.run(() => updateTenant({ data: { isPublished: false } })).then((ok) => { if (ok) setJustPublished(false); }); }}>{lang === "ar" ? "إلغاء النشر" : "Unpublish"}</Button><Button type="button" variant="outline" className="min-h-11" onClick={() => setConfirmUnpublish(false)}>{lang === "ar" ? "إبقاء النشر" : "Keep published"}</Button></div></div></Sheet> : null}
        {!tenant.isPublished && !completion.publishReady ? <p id="publish-blocked-hint" className="text-xs text-muted">{lang === "ar" ? "زر النشر معطّل حتى يكتمل تصنيف واحد وصنف متاح واحد على الأقل." : "Publish stays disabled until you have at least one category and one available item."}</p> : null}
      </section>

      <section className="grid gap-3 rounded-xl border border-line p-5">
        <h2 className="font-medium">{lang === "ar" ? "الفوترة" : "Billing"}</h2>
        <p className="text-sm text-ink-soft">
          {lang === "ar"
            ? "راجع خطتك وفواتير الاشتراك الصادرة، ثم اطبع الفاتورة أو شاركها عبر واتساب. لا يوجد تحصيل تلقائي من هذه الصفحة."
            : "Review your plan and issued subscription invoices, then print or share an invoice through WhatsApp. No automatic collection happens here."}
        </p>
        <div>
          <Button asChild variant="outline">
            <Link to="/studio/billing">{lang === "ar" ? "فتح الفوترة والفواتير" : "Open billing & invoices"}</Link>
          </Button>
        </div>
      </section>

      <section className="grid gap-3 rounded-xl border border-line p-5">
        <h2 className="font-medium">{t(copy.studio.slug, lang)}</h2>
        <Field label={lang === "ar" ? "الرابط العام" : "Public URL"}>
          <Input readOnly value={typeof window !== "undefined" ? `${window.location.origin}${publicHref}` : publicHref} />
        </Field>
        <div className="flex items-center gap-2"><Button type="button" variant="outline" onClick={() => { void navigator.clipboard?.writeText(`${window.location.origin}${publicHref}`).then(() => setCopied(true)).catch(() => setCopied(false)); }}>{lang === "ar" ? "نسخ الرابط" : "Copy link"}</Button>{copied ? <span role="status" className="text-sm text-good">{lang === "ar" ? "تم النسخ" : "Copied"}</span> : null}</div>
        <p className="text-xs text-muted">
          {lang === "ar" ? "تغيير الرابط غير متاح بعد النشر لتفادي كسر رموز QR المطبوعة." : "The slug stays stable so printed QR codes keep working."}
        </p>
      </section>

      <GuestRelationshipSettings lang={lang} />

      <AccountSecurity lang={lang} />

      <section className="grid gap-2 rounded-xl border border-line p-5 text-sm text-ink-soft">
        <p>{lang === "ar" ? "صلاحيتك:" : "Your role:"} {lang === "ar" ? ({ owner: "مالك", admin: "مسؤول", editor: "محرر", staff: "موظف" } as Record<string, string>)[snapshot.role] ?? snapshot.role : snapshot.role}</p>
        <p>{snapshot.members.length} {lang === "ar" ? "أعضاء" : "members"}</p>
      </section>
    </div>
  );
}
