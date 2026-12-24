import { useEffect, useState } from "react";
import { createFileRoute, Link, Navigate, useNavigate } from "@tanstack/react-router";
import { GROK_PROVIDERS, authClient, authEnabled, signIn } from "@/lib/auth/client";
import { getPendingInvitationToken } from "@/lib/auth/invitation-context";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { validateCustomerRegistrationContract } from "@/lib/auth/customer-registration";
import { customerRegistrationSchema, GENERIC_REGISTRATION_ERROR } from "@/lib/auth/customer-registration-contract";
import { LangToggle } from "@/components/lang-toggle";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { LoadingState, ErrorState } from "@/components/state-panel";
import { useLang } from "@/lib/lang";
import { copy, t } from "@/lib/menu/i18n";
import { MenuunLogo } from "@/components/menuun-logo";
import { MarketingFooter } from "@/components/marketing-footer";
import { getTheme } from "@/lib/theme";
import { mergeSignupIntent, parseSignupIntent, planDisplayName, readSignupIntent, saveSignupIntent, type SignupIntent } from "@/lib/menu/signup-intent";
import { trackMarketingEvent } from "@/lib/menu/marketing-funnel";

export const Route = createFileRoute("/login")({ component: Login });

function initialMode(): "in" | "up" { if (typeof window === "undefined") return "in"; return new URLSearchParams(window.location.search).get("mode") === "signup" ? "up" : "in"; }
function verifiedNotice(): boolean { if (typeof window === "undefined") return false; return new URLSearchParams(window.location.search).get("verified") === "1"; }
function Login() {
  const { lang } = useLang();
  const navigate = useNavigate();
  const { user, isPending, error: sessionError, refresh } = useCurrentUserState();
  const [mode, setMode] = useState<"in" | "up">(initialMode);
  const [loginMethod, setLoginMethod] = useState<"email" | "phone">("email");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [verified, setVerified] = useState(verifiedNotice);
  const [showPassword, setShowPassword] = useState(false);
  const [fieldError, setFieldError] = useState<{ field: string; message: string } | null>(null);
  const [intent, setIntent] = useState<SignupIntent>({ theme: null, plan: null });
  const invite = getPendingInvitationToken();
  // Preserve theme/plan intent chosen on marketing surfaces through signup
  // and email verification; onboarding applies the theme and acknowledges
  // the plan (Batch B). Invalid values are dropped by the parser.
  useEffect(() => {
    try {
      const merged = mergeSignupIntent(parseSignupIntent(window.location.search), readSignupIntent(window.localStorage));
      saveSignupIntent(window.localStorage, merged);
      setIntent(merged);
      if (initialMode() === "up") {
        trackMarketingEvent({ event: "signup_view", page: "login", lang, plan: merged.plan ?? undefined, theme: merged.theme ?? undefined });
      }
    } catch { /* storage unavailable; URL intent simply is not persisted */ }
  }, []);

  if (isPending) return <LoadingState label="جارٍ التحقق…" />;
  if (user && invite) return <Navigate to="/invite/$token" params={{ token: invite }} />;
  if (user) return <Navigate to="/studio" />;
  if (sessionError && !busy) return <ErrorState message={sessionError} onRetry={refresh} />;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = new FormData(e.currentTarget);
    const identity = String(form.get("identity") || "").trim();
    const password = String(form.get("password") || "");
    const name = String(form.get("name") || "").trim();
    const phone = String(form.get("phone") || "").trim();
    setBusy(true); setError(""); setFieldError(null);
    try {
      if (mode === "up") {
        const email = identity.toLowerCase();
        const contract = customerRegistrationSchema.safeParse({
          fullName: name,
          phone,
          email,
          password,
          // No separate confirm field (show/hide toggle instead); the
          // contract still receives a matching confirmation value.
          confirmPassword: password,
        });
        if (!contract.success) {
          const issue = contract.error.issues[0];
          const fieldMessages: Record<string, [string, string, string]> = {
            fullName: ["name", "أدخل اسمك الكامل.", "Enter your full name."],
            phone: ["phone", "أدخل رقم جوال سعودي صحيح.", "Enter a valid Saudi phone number."],
            email: ["identity", "أدخل بريدًا إلكترونيًا صحيحًا.", "Enter a valid email address."],
            password: ["password", "كلمة المرور 8 أحرف على الأقل.", "Password must be at least 8 characters."],
          };
          const mapped = fieldMessages[String(issue?.path[0] ?? "")];
          if (mapped) {
            setFieldError({ field: mapped[0], message: lang === "ar" ? mapped[1] : mapped[2] });
            setBusy(false);
            return;
          }
          throw new Error(lang === "ar" ? "تحقق من بيانات التسجيل." : "Check your registration details.");
        }
        let validationResult: Awaited<ReturnType<typeof validateCustomerRegistrationContract>>;
        try {
          validationResult = await validateCustomerRegistrationContract({ data: contract.data });
        } catch {
          throw new Error(lang === "ar" ? "تحقق من بيانات التسجيل." : "Check your registration details.");
        }
        if (!validationResult.ok) {
          if (validationResult.code === "invalid") {
            setFieldError({ field: "phone", message: lang === "ar" ? "أدخل رقم جوال سعودي صحيح." : "Enter a valid Saudi phone number." });
            setBusy(false);
            return;
          }
          throw new Error(GENERIC_REGISTRATION_ERROR[lang]);
        }
        trackMarketingEvent({ event: "signup_submitted", page: "login", lang, plan: intent.plan ?? undefined, theme: intent.theme ?? undefined });
        const result = await authClient.signUp.email({ email, password, name, phoneNumber: validationResult.data.phone ?? undefined });
        if (result.error) throw new Error(GENERIC_REGISTRATION_ERROR[lang]);
        trackMarketingEvent({ event: "signup_completed", page: "login", lang, plan: intent.plan ?? undefined, theme: intent.theme ?? undefined });
        try { window.sessionStorage.setItem("menuun.pending-registration-email", email); } catch { /* storage may be unavailable */ }
        const verification = await authClient.sendVerificationEmail({
          email,
          callbackURL: invite ? "/invite/" + encodeURIComponent(invite) : "/login?verified=1",
        });
        if (verification.error) {
          throw new Error(lang === "ar" ? "تم إنشاء الحساب، لكن تعذر إرسال رسالة التحقق. افتح صفحة التحقق لإعادة الإرسال." : "Your account was created, but the verification email could not be sent. Open the verification page to resend it.");
        }
        window.location.assign("/verify-email" + (invite ? "?invite=" + encodeURIComponent(invite) : ""));
        return;
      }
      if (loginMethod === "phone") {
        const result = await authClient.signIn.phoneNumber({ phoneNumber: identity, password });
        if (result.error) throw new Error(lang === "ar" ? "رقم الجوال أو كلمة المرور غير صحيحة" : "Invalid phone number or password");
      } else {
        const result = await authClient.signIn.email({ email: identity.toLowerCase(), password });
        if (result.error) throw new Error(lang === "ar" ? "البريد الإلكتروني أو كلمة المرور غير صحيحة" : "Invalid email or password");
      }
      await refresh();
      if (invite) await navigate({ to: "/invite/$token", params: { token: invite }, replace: true });
      else await navigate({ to: "/studio", replace: true });
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : t(copy.auth.error, lang));
    } finally { setBusy(false); }
  }

  const isPhoneLogin = mode === "in" && loginMethod === "phone";
  const signup = mode === "up";
  return <main data-platform-chrome data-auth-page dir={lang === "ar" ? "rtl" : "ltr"} className="flex min-h-dvh flex-col items-center bg-paper px-5 py-10 text-ink">
    <div className="my-auto w-full max-w-md grid gap-6">
      <div className="flex items-center justify-between"><Link to="/" aria-label={lang === "ar" ? "Menuun — الصفحة الرئيسية" : "Menuun — home"} className="inline-flex min-h-10 items-center"><MenuunLogo lang={lang} decorative className="h-9 w-auto" /></Link><div className="flex items-center gap-2"><ThemeToggle /><LangToggle /></div></div>
      <div className="grid gap-2"><p className="text-sm font-medium text-accent">{lang === "ar" ? "ابدأ مع Menuun" : "Start with Menuun"}</p><h1 className="font-display text-2xl font-semibold">{signup ? (lang === "ar" ? "أنشئ حسابك مجانًا" : "Create your free account") : t(copy.auth.title, lang)}</h1><p className="text-sm leading-6 text-muted">{invite ? (lang === "ar" ? "أنت مدعو للانضمام إلى فريق نشاط. استخدم البريد المدعو، وبعد التحقق ستعود لقبول الدعوة." : "You are invited to join a business team. Use the invited email; after verification you will return to accept the invitation.") : signup ? (lang === "ar" ? "أدخل بيانات حسابك، ثم أكمل إعداد نشاطك." : "Enter your account details, then continue setting up your business.") : t(copy.auth.subtitle, lang)}</p></div>
      {signup && (intent.plan || intent.theme) ? <p className="rounded-xl border border-line bg-sand/30 p-3 text-sm leading-6 text-ink-soft" role="status">{intent.plan ? (lang === "ar" ? `اخترت باقة «${planDisplayName(intent.plan, lang)}». ` : `You chose the ${planDisplayName(intent.plan, lang)} plan. `) : ""}{intent.theme ? (lang === "ar" ? `وسنبدأ بتصميم «${getTheme(intent.theme).name.ar}». ` : `We will start with the ${getTheme(intent.theme).name.en} theme. `) : ""}{lang === "ar" ? "تبدأ بتجربة كاملة 14 يوماً، ولن يتم تحصيل أي رسوم تلقائياً." : "You start with a full 14-day trial, and nothing is charged automatically."}</p> : signup ? <p className="rounded-xl border border-line bg-sand/30 p-3 text-sm leading-6 text-ink-soft" role="status">{lang === "ar" ? "تجربة كاملة 14 يوماً بكل المزايا المتقدمة، ثم تختار الاستمرار مجاناً أو الترقية. لا تحصيل تلقائي." : "Full 14-day trial with all advanced features, then stay free or upgrade. No automatic charge."}</p> : null}
      {authEnabled ? <>
        <div className="grid gap-2">{GROK_PROVIDERS.map((p) => <Button key={p.providerId} type="button" variant="outline" disabled={busy} onClick={() => signIn(p.providerId, { callbackURL: invite ? `/invite/${encodeURIComponent(invite)}` : "/studio" })}>{t(copy.auth.google, lang)}</Button>)}</div><p className="text-center text-xs text-muted">{t(copy.auth.or, lang)}</p>
        {verified ? <p className="rounded-xl border border-line bg-sand/20 p-3 text-sm text-ink-soft" role="status">{lang === "ar" ? "تم التحقق من بريدك الإلكتروني. يمكنك تسجيل الدخول الآن." : "Your email has been verified. You can sign in now."}</p> : null}
        <form className="grid gap-3" onSubmit={onSubmit} onChange={() => setFieldError(null)} noValidate={signup}>
          {signup ? <Field label={lang === "ar" ? "الاسم الكامل" : "Full name"} error={fieldError?.field === "name" ? fieldError.message : undefined} errorId="signup-name-error"><Input name="name" required minLength={2} maxLength={100} autoComplete="name" aria-invalid={fieldError?.field === "name" || undefined} aria-describedby={fieldError?.field === "name" ? "signup-name-error" : undefined} /></Field> : null}
                    {signup ? <Field label={lang === "ar" ? "رقم الجوال السعودي (اختياري الآن)" : "Saudi phone number (optional for now)"} hint={lang === "ar" ? "يمكنك تركه فارغاً وإضافته في خطوة إعداد مساحتك، حيث نستخدمه للتواصل بشأن حسابك وإعداد منيوك." : "You can leave it empty and add it when setting up your workspace, where we use it to contact you about your account and menu setup."} error={fieldError?.field === "phone" ? fieldError.message : undefined} errorId="signup-phone-error"><Input name="phone" type="tel" minLength={8} maxLength={30} inputMode="tel" autoComplete="tel" placeholder="05XXXXXXXX" dir="ltr" className="text-start" aria-invalid={fieldError?.field === "phone" || undefined} aria-describedby={fieldError?.field === "phone" ? "signup-phone-error" : undefined} /></Field> : null}
          {mode === "in" ? <div className="grid grid-cols-2 gap-2 rounded-xl border border-line bg-sand/20 p-1"><button type="button" className={`rounded-lg px-3 py-2 text-sm ${loginMethod === "email" ? "bg-paper font-medium shadow-sm" : "text-muted"}`} onClick={() => setLoginMethod("email")} disabled={busy}>{lang === "ar" ? "بالبريد" : "Email"}</button><button type="button" className={`rounded-lg px-3 py-2 text-sm ${loginMethod === "phone" ? "bg-paper font-medium shadow-sm" : "text-muted"}`} onClick={() => setLoginMethod("phone")} disabled={busy}>{lang === "ar" ? "بالجوال" : "Phone"}</button></div> : null}
          <Field label={mode === "up" || !isPhoneLogin ? t(copy.auth.email, lang) : (lang === "ar" ? "رقم الجوال" : "Phone number")} error={fieldError?.field === "identity" ? fieldError.message : undefined} errorId="signup-email-error"><Input name="identity" type={mode === "up" || !isPhoneLogin ? "email" : "tel"} required autoComplete={mode === "up" || !isPhoneLogin ? "email" : "tel"} placeholder={isPhoneLogin ? "+9665XXXXXXXX" : undefined} aria-invalid={fieldError?.field === "identity" || undefined} aria-describedby={fieldError?.field === "identity" ? "signup-email-error" : undefined} /></Field>
          <Field label={t(copy.auth.password, lang)} hint={signup ? (lang === "ar" ? "8 أحرف على الأقل." : "At least 8 characters.") : undefined} error={fieldError?.field === "password" ? fieldError.message : undefined} errorId="signup-password-error">
            <span className="relative block">
              <Input name="password" type={showPassword ? "text" : "password"} required minLength={8} autoComplete={signup ? "new-password" : "current-password"} className="pe-16" aria-invalid={fieldError?.field === "password" || undefined} aria-describedby={fieldError?.field === "password" ? "signup-password-error" : undefined} />
              <button type="button" aria-pressed={showPassword} onClick={() => setShowPassword((value) => !value)} className="absolute inset-y-0 end-1 my-auto h-9 rounded-lg px-2 text-xs font-medium text-muted hover:text-ink">{showPassword ? (lang === "ar" ? "إخفاء" : "Hide") : (lang === "ar" ? "إظهار" : "Show")}</button>
            </span>
          </Field>
          {isPhoneLogin ? <p className="text-xs leading-5 text-muted">{lang === "ar" ? "الدخول بالجوال متاح للحسابات التي تم اعتماد رقمها. لا نستخدم SMS OTP في التسجيل الحالي." : "Phone sign-in is available for accounts with an approved number. SMS OTP is not used for signup currently."}</p> : null}
          {signup ? <p className="text-xs leading-5 text-muted">{lang === "ar" ? <>بإنشاء الحساب أنت توافق على <Link to="/terms" className="underline underline-offset-4 hover:text-ink">شروط الاستخدام</Link> و<Link to="/privacy" className="underline underline-offset-4 hover:text-ink">سياسة الخصوصية</Link>.</> : <>By creating an account you agree to the <Link to="/terms" className="underline underline-offset-4 hover:text-ink">Terms of Service</Link> and <Link to="/privacy" className="underline underline-offset-4 hover:text-ink">Privacy Policy</Link>.</>}</p> : null}
          {error ? <p className="text-sm text-bad" role="alert">{error}</p> : null}
          <Button type="submit" disabled={busy}>{busy ? t(copy.state.loading, lang) : signup ? (lang === "ar" ? "إنشاء الحساب" : "Create account") : t(copy.auth.signIn, lang)}</Button>
        </form>
        {!signup && loginMethod === "email" ? <Link to="/forgot-password" data-auth-link className="text-center text-sm text-ink-soft underline-offset-4 hover:underline">{lang === "ar" ? "نسيت كلمة المرور؟" : "Forgot password?"}</Link> : null}
        <button type="button" data-auth-link className="text-sm text-ink-soft underline-offset-4 hover:underline" disabled={busy} onClick={() => { const next = mode === "up" ? "in" : "up"; setMode(next); if (next === "up") setLoginMethod("email"); }}>{signup ? (lang === "ar" ? "لدي حساب بالفعل" : "I already have an account") : t(copy.auth.noAccount, lang)}</button>
      </> : <p className="text-sm text-muted">{t(copy.state.unavailable, lang)}</p>}
      <Link to="/" data-auth-link className="text-center text-sm text-muted underline-offset-4 hover:underline">{lang === "ar" ? "العودة إلى الموقع" : "Back to website"}</Link>
      <MarketingFooter />
    </div>
  </main>;
}
