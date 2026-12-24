import { useCallback, useEffect, useState } from "react";
import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { RedirectToSignIn } from "@/lib/auth/gates";
import { signOut } from "@/lib/auth/client";
import { getPendingInvitationToken } from "@/lib/auth/invitation-context";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { getMyStudio } from "@/lib/menu/owner";
import { saveCustomerRegistrationPhone } from "@/lib/auth/customer-registration";
import { getSelfServeWorkspaceEligibility, provisionCustomerWorkspace, selfServeWorkspaceSetupSchema } from "@/lib/menu/self-serve-provisioning";
import { LangToggle } from "@/components/lang-toggle";
import { LoadingState, ErrorState } from "@/components/state-panel";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { useLang } from "@/lib/lang";
import { MenuunLogo } from "@/components/menuun-logo";
import { MENU_THEMES, type ThemeKey } from "@/lib/theme";
import { clearStoredSignupIntent, planDisplayName, readStoredSignupIntent, type SignupIntent } from "@/lib/menu/signup-intent";
import { managedSetupWhatsAppUrl } from "@/lib/menu/managed-setup";
import { trackMarketingEvent } from "@/lib/menu/marketing-funnel";
import { slugify } from "@/lib/utils";

export const Route = createFileRoute("/onboarding")({ component: Onboarding });

type BusinessType = "restaurant" | "cafe" | "bakery" | "dessert" | "food_truck" | "other";

function Onboarding() {
  const { lang } = useLang();
  const { user, isPending } = useCurrentUserState();
  const [checking, setChecking] = useState(true);
  const [checkError, setCheckError] = useState("");
  const [hasTenant, setHasTenant] = useState(false);
  const [eligible, setEligible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [provisioned, setProvisioned] = useState(false);
  const [recoveryPhone, setRecoveryPhone] = useState("");
  const [recoveryBusy, setRecoveryBusy] = useState(false);

  const checkAccess = useCallback(async () => {
    if (!user) { setChecking(false); return; }
    setChecking(true);
    setCheckError("");
    const pendingInvitation = getPendingInvitationToken();
    if (pendingInvitation) {
      window.location.replace(`/invite/${encodeURIComponent(pendingInvitation)}`);
      return;
    }
    try {
      const studio = await getMyStudio({ data: {} });
      if (!studio.ok) { setCheckError(studio.error); return; }
      if ("tenant" in studio.data && studio.data.tenant) { setHasTenant(true); return; }
      const result = await getSelfServeWorkspaceEligibility();
      if (!result.ok) { setCheckError(result.error); return; }
      setEligible(result.data.eligible);
    } catch (err) {
      setCheckError(err instanceof Error ? err.message : (lang === "ar" ? "تعذر التحقق من الحساب" : "Could not verify the account"));
    } finally {
      setChecking(false);
    }
  }, [lang, user]);

  useEffect(() => { void checkAccess(); }, [checkAccess]);

  async function handleExit() {
    try {
      await signOut("/login");
    } catch (err) {
      setCheckError(err instanceof Error && err.message ? err.message : (lang === "ar" ? "تعذر تسجيل الخروج. حاول مرة أخرى." : "Could not sign out. Try again."));
    }
  }

  async function repairPhone(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (recoveryBusy) return;
    setRecoveryBusy(true);
    setCheckError("");
    try {
      const result = await saveCustomerRegistrationPhone({ data: { phone: recoveryPhone } });
      if (!result.ok) {
        if (result.code === "invalid") throw new Error(lang === "ar" ? "أدخل رقم جوال سعودي صحيح." : "Enter a valid Saudi phone number.");
        if (result.code === "conflict") throw new Error(lang === "ar" ? "رقم الجوال مستخدم بالفعل. تواصل مع الدعم إذا كان هذا حسابك." : "That phone number is already in use. Contact support if this is your account.");
        throw new Error(lang === "ar" ? "تعذر حفظ رقم الجوال لهذا الحساب." : "We couldn't save the phone number for this account.");
      }
      setRecoveryPhone("");
      await checkAccess();
    } catch (err) {
      setCheckError(err instanceof Error && err.message ? err.message : (lang === "ar" ? "تعذر حفظ رقم الجوال." : "Could not save the phone number."));
    } finally {
      setRecoveryBusy(false);
    }
  }


  if (isPending || checking) return <LoadingState label={lang === "ar" ? "جارٍ التحقق…" : "Checking…"} />;
  if (!user) return <RedirectToSignIn />;
  if (hasTenant || provisioned) return <Navigate to="/studio" replace />;
  if (checkError) return <main dir={lang === "ar" ? "rtl" : "ltr"} className="grid min-h-dvh place-items-center bg-paper px-5 py-10 text-ink"><section className="w-full max-w-xl rounded-3xl border border-line bg-white p-6 shadow-sm md:p-8"><ErrorState message={checkError} onRetry={() => void checkAccess()} /><div className="mt-4 flex flex-wrap gap-2"><Button type="button" variant="ghost" onClick={() => void handleExit()}>{lang === "ar" ? "تسجيل الخروج والعودة لتسجيل الدخول" : "Sign out and return to login"}</Button></div></section></main>;
  if (!eligible) return <main dir={lang === "ar" ? "rtl" : "ltr"} className="grid min-h-dvh place-items-center bg-paper px-5 py-10 text-ink"><section className="w-full max-w-xl rounded-3xl border border-line bg-white p-6 shadow-sm md:p-8"><div className="grid gap-2"><p className="text-sm font-medium text-accent">{lang === "ar" ? "نحتاج خطوة صغيرة" : "One small step"}</p><h1 className="font-display text-2xl font-semibold">{lang === "ar" ? "أكمل رقم الجوال السعودي" : "Complete your Saudi phone number"}</h1><p className="text-sm leading-6 text-muted">{lang === "ar" ? "خطوة أخيرة قبل إنشاء مساحتك: نحتاج رقم جوالك السعودي للتواصل بشأن حسابك وإعداد منيوك. أضفه هنا وتابع مباشرة — حسابك جاهز ولا حاجة لإعادة إنشائه." : "One last step before creating your workspace: we need your Saudi phone number to contact you about your account and menu setup. Add it here and continue — your account is ready, no need to recreate it."}</p></div><form className="mt-6 grid gap-4" onSubmit={repairPhone}><Field label={lang === "ar" ? "رقم الجوال السعودي" : "Saudi phone number"}><Input value={recoveryPhone} onChange={(event) => setRecoveryPhone(event.target.value)} name="recoveryPhone" type="tel" required minLength={8} maxLength={30} inputMode="tel" autoComplete="tel" placeholder="05XXXXXXXX" /></Field>{checkError ? <p className="text-sm text-bad" role="alert">{checkError}</p> : null}<Button type="submit" disabled={recoveryBusy}>{recoveryBusy ? (lang === "ar" ? "جارٍ الحفظ…" : "Saving…") : (lang === "ar" ? "حفظ الرقم والمتابعة" : "Save number & continue")}</Button><Button type="button" variant="outline" onClick={() => void checkAccess()} disabled={recoveryBusy}>{lang === "ar" ? "إعادة المحاولة" : "Try again"}</Button><Button type="button" variant="ghost" onClick={() => void handleExit()} disabled={recoveryBusy}>{lang === "ar" ? "تسجيل الخروج والعودة لتسجيل الدخول" : "Sign out and return to login"}</Button></form></section></main>;

  return <SelfServeWorkspaceSetup busy={busy} setBusy={setBusy} error={formError} setError={setFormError} onProvisioned={() => setProvisioned(true)} onExit={() => void handleExit()} />;
}

function SelfServeWorkspaceSetup({ busy, setBusy, error, setError, onProvisioned, onExit }: { busy: boolean; setBusy: (value: boolean) => void; error: string; setError: (value: string) => void; onProvisioned: () => void; onExit: () => void }) {
  const { lang } = useLang();
  const [businessType, setBusinessType] = useState<BusinessType>("restaurant");
  const [nameAr, setNameAr] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [themeKey, setThemeKey] = useState<ThemeKey>("essential");
  const [intent, setIntent] = useState<SignupIntent>({ theme: null, plan: null });
  // Theme/plan chosen before signup (Batch B): preselect the theme so it is
  // applied at provisioning, and acknowledge the plan honestly — the trial
  // covers all advanced features and nothing is charged automatically.
  useEffect(() => {
    const stored = readStoredSignupIntent();
    setIntent(stored);
    if (stored.theme) setThemeKey(stored.theme);
  }, []);
  const previewSlug = slugify(nameEn.trim() || nameAr.trim()).slice(0, 63);
  const businessTypes: Array<[BusinessType, string, string]> = [
    ["restaurant", "مطعم", "Restaurant"], ["cafe", "كافيه", "Café"], ["bakery", "مخبز", "Bakery"],
    ["dessert", "حلويات", "Dessert"], ["food_truck", "عربة طعام", "Food truck"], ["other", "نشاط آخر", "Other"],
  ];

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const data = { nameAr: String(form.get("nameAr") ?? "").trim(), nameEn: String(form.get("nameEn") ?? "").trim() || undefined, businessType, descriptionAr: String(form.get("descriptionAr") ?? "").trim() || undefined, whatsappConsent: form.get("whatsappConsent") === "on", themeKey };
    const parsed = selfServeWorkspaceSetupSchema.safeParse(data);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const message = issue?.path[0] === "nameAr" ? (lang === "ar" ? "أدخل اسم البراند." : "Enter the brand name.") : issue?.path[0] === "nameEn" ? (lang === "ar" ? "تحقق من الاسم بالإنجليزية." : "Check the English brand name.") : issue?.path[0] === "descriptionAr" ? (lang === "ar" ? "تحقق من الوصف المختصر." : "Check the short description.") : (lang === "ar" ? "اختر نوع النشاط." : "Choose a business type.");
      setError(message);
      return;
    }
    setBusy(true); setError("");
    try {
      const result = await provisionCustomerWorkspace({ data: parsed.data });
      if (!result.ok) throw new Error(result.error);
      trackMarketingEvent({ event: "workspace_created", page: "onboarding", lang, theme: themeKey });
      clearStoredSignupIntent();
      onProvisioned();
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : (lang === "ar" ? "تعذر إنشاء مساحة العمل." : "We couldn't create the workspace."));
    } finally { setBusy(false); }
  }

  return <main dir={lang === "ar" ? "rtl" : "ltr"} className="grid min-h-dvh place-items-center bg-paper px-5 py-10 text-ink">
    <section className="w-full max-w-xl rounded-3xl border border-line bg-white p-6 shadow-sm md:p-8">
      <div className="flex items-center justify-between"><Link to="/" aria-label={lang === "ar" ? "Menuun — الصفحة الرئيسية" : "Menuun — home"} className="inline-flex min-h-10 items-center"><MenuunLogo lang={lang} decorative className="h-9 w-auto" /></Link><LangToggle /></div>
      <ol className="mt-8 grid grid-cols-3 gap-2 text-xs" aria-label={lang === "ar" ? "خطوات الإعداد" : "Setup steps"}>
        {(lang === "ar" ? ["إنشاء الحساب", "مساحة العمل", "إضافة المنيو والنشر"] : ["Create account", "Workspace", "Add menu & publish"]).map((step, index) => (
          <li key={step} aria-current={index === 1 ? "step" : undefined} className="grid gap-1.5">
            <span aria-hidden="true" className={`h-1.5 rounded-full ${index <= 1 ? "bg-accent" : "bg-line"}`} />
            <span className={index === 1 ? "font-semibold text-ink" : "text-muted"}>{index + 1}. {step}</span>
          </li>
        ))}
      </ol>
      <div className="mt-6 grid gap-2"><p className="text-sm font-medium text-accent">{lang === "ar" ? "الخطوة 2 من 3" : "Step 2 of 3"}</p><h1 className="font-display text-2xl font-semibold">{lang === "ar" ? "جهّز مساحة عملك" : "Set up your workspace"}</h1><p className="text-sm leading-6 text-muted">{lang === "ar" ? "اسم نشاطك وتصميمه فقط الآن — بعدها تدخل الاستوديو لإضافة أصنافك ونشر منيوك. لا موافقة يدوية ولا انتظار." : "Just your business name and theme now — then you enter Studio to add items and publish. No manual approval, no waiting."}</p></div>
      {intent.plan ? <p className="mt-4 rounded-xl border border-line bg-sand/30 p-3 text-sm leading-6 text-ink-soft" role="status">{lang === "ar" ? `باقة «${planDisplayName(intent.plan, lang)}» التي اخترتها محفوظة كاختيارك. تبدأ الآن بتجربة كاملة 14 يوماً بكل المزايا، وتطلب الباقة من حسابك لاحقاً — لا تحصيل تلقائي.` : `Your chosen ${planDisplayName(intent.plan, lang)} plan is remembered. You start with a full 14-day trial of every feature and request the plan later from your account — no automatic charge.`}</p> : null}
      <form className="mt-7 grid gap-4" onSubmit={submit} noValidate>
        <Field label={lang === "ar" ? "اسم البراند أو المطعم" : "Brand / restaurant name"}><Input name="nameAr" value={nameAr} onChange={(event) => setNameAr(event.target.value)} required minLength={2} maxLength={80} autoComplete="organization" /></Field>
        <Field label={lang === "ar" ? "الاسم بالإنجليزية (اختياري)" : "English name (optional)"}><Input name="nameEn" value={nameEn} onChange={(event) => setNameEn(event.target.value)} maxLength={80} autoComplete="organization" /></Field>
        {nameAr.trim() ? <p className="rounded-xl border border-line bg-sand/25 px-4 py-3 text-sm leading-6" aria-live="polite"><span className="font-semibold">{nameAr.trim()}</span>{previewSlug ? <span className="text-muted"> · <span dir="ltr">menuun.com/m/{previewSlug}</span></span> : null}<span className="block text-xs text-muted">{lang === "ar" ? "معاينة تقريبية لاسمك ورابط منيوك — يمكنك تعديلهما لاحقاً من الاستوديو." : "Approximate preview of your name and menu link — both can be changed later in Studio."}</span></p> : null}
        <div className="grid gap-2"><label className="text-sm font-medium">{lang === "ar" ? "نوع النشاط" : "Business type"}</label><div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="group" aria-label={lang === "ar" ? "نوع النشاط" : "Business type"}>{businessTypes.map(([value, ar, en]) => <button key={value} type="button" disabled={busy} aria-pressed={businessType === value} onClick={() => setBusinessType(value)} className={`min-h-11 rounded-xl border px-3 py-3 text-sm transition ${businessType === value ? "border-foreground bg-foreground text-background" : "border-line bg-white"}`}>{lang === "ar" ? ar : en}</button>)}</div></div>
        <div className="grid gap-2"><label className="text-sm font-medium">{lang === "ar" ? "تصميم المنيو" : "Menu theme"}{intent.theme ? <span className="ms-2 text-xs font-normal text-muted">{lang === "ar" ? "(اخترته قبل التسجيل — يمكنك تغييره)" : "(chosen before signup — you can change it)"}</span> : null}</label><div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="group" aria-label={lang === "ar" ? "تصميم المنيو" : "Menu theme"}>{MENU_THEMES.map((theme) => <button key={theme.key} type="button" disabled={busy} aria-pressed={themeKey === theme.key} onClick={() => setThemeKey(theme.key)} className={`min-h-11 rounded-xl border px-3 py-3 text-sm transition ${themeKey === theme.key ? "border-foreground bg-foreground text-background" : "border-line bg-white"}`}>{lang === "ar" ? theme.name.ar : theme.name.en}</button>)}</div><p className="text-xs leading-5 text-muted">{lang === "ar" ? "كل التصاميم الخمسة متاحة في كل الباقات، ويمكنك التبديل بينها لاحقاً دون فقدان أصنافك." : "All five themes are available on every plan, and you can switch later without losing your items."}</p></div>
        <Field label={lang === "ar" ? "وصف مختصر (اختياري)" : "Short description (optional)"}><textarea name="descriptionAr" rows={3} maxLength={160} className="w-full rounded-xl border border-line bg-white px-4 py-3 text-sm outline-none focus:ring-2" /></Field>
        <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-line bg-white px-4 py-3 text-sm leading-6">
          <input type="checkbox" name="whatsappConsent" className="mt-1 h-5 w-5 shrink-0 accent-current" />
          <span>{lang === "ar" ? "أوافق على أن يتواصل معي فريق Menuun عبر واتساب على رقم جوالي المسجل لمساعدتي في إكمال إعداد المنيو والدعم. (اختياري)" : "I agree that the Menuun team may contact me on WhatsApp at my registered mobile number to help me finish setting up my menu and for support. (Optional)"}</span>
        </label>
        {error ? <p className="text-sm text-bad" role="alert">{error}</p> : null}<Button type="submit" disabled={busy} className="mt-2 w-full">{busy ? (lang === "ar" ? "جارٍ إنشاء مساحة العمل…" : "Creating workspace…") : (lang === "ar" ? "إنشاء مساحة العمل والمتابعة" : "Create workspace & continue")}</Button>
      </form>
      <div className="mt-5 grid gap-3 rounded-2xl border border-line bg-sand/25 p-4 text-sm leading-6">
        <p className="font-medium">{lang === "ar" ? "لا وقت لإدخال الأصناف بنفسك؟" : "No time to enter items yourself?"}</p>
        <p className="text-muted">{lang === "ar" ? "أنشئ مساحتك الآن، ثم أرسل صور منيوك أو ملفه عبر واتساب ونجهّزه لك جاهزاً للنشر خلال 48 ساعة من استلامه كاملاً — اطلب عرضاً قبل أي التزام. ويمكنك أيضاً استيراد أصنافك بنفسك من الاستوديو." : "Create your workspace now, then send your menu photos or file on WhatsApp and we prepare it publish-ready within 48 hours of receiving it complete — request a quote before any commitment. You can also import items yourself in Studio."}</p>
        <a href={managedSetupWhatsAppUrl(lang === "ar" ? "ar" : "en")} target="_blank" rel="noopener noreferrer" onClick={() => trackMarketingEvent({ event: "managed_quote_click", page: "onboarding", source: "onboarding_managed", lang })} className="inline-flex min-h-11 w-fit items-center rounded-xl border border-line bg-white px-4 text-sm font-medium">{lang === "ar" ? "اطلب عرض إعداد مُدار" : "Request a managed-setup quote"}</a>
      </div>
      <div className="mt-4 flex justify-center"><Button type="button" variant="ghost" onClick={onExit} disabled={busy}>{lang === "ar" ? "تسجيل الخروج" : "Sign out"}</Button></div>
    </section>
  </main>;
}
