import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Check, ArrowUpLeft, MessageCircle } from "lucide-react";
import { LangToggle } from "@/components/lang-toggle";
import { ThemeToggle } from "@/components/theme-toggle";
import { MarketingFooter } from "@/components/marketing-footer";
import { useLang } from "@/lib/lang";
import { COMMERCIAL_PLAN_FEATURES, COMMERCIAL_PLANS, getAnnualDiscountPercent, getCommercialPrice, type BillingInterval } from "@/lib/menu/commercial-catalog";
import { MANAGED_SETUP_TURNAROUND_HOURS, managedSetupWhatsAppUrl } from "@/lib/menu/managed-setup";

export const Route = createFileRoute("/pricing")({ component: Pricing });

function Pricing() {
  const { lang } = useLang();
  const [billingInterval, setBillingInterval] = useState<BillingInterval>("monthly");
  return (
    <div data-platform-chrome data-pricing-page className="min-h-dvh bg-paper text-ink">
      <header className="sticky top-0 z-30 border-b border-line/70 bg-paper/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4">
          <Link to="/" className="font-display text-xl font-semibold">{lang === "ar" ? "منيو" : "Menu"}</Link>
          <div className="flex items-center gap-2"><ThemeToggle /><LangToggle /><Link to="/login" className="hidden h-10 items-center rounded-xl bg-ink px-4 text-sm text-paper sm:inline-flex">{lang === "ar" ? "ابدأ الآن" : "Get started"}</Link></div>
        </div>
      </header>

      <main>
        <section className="mx-auto max-w-4xl px-5 pb-10 pt-14 text-center lg:pt-20">
          <p className="text-sm font-semibold text-accent">{lang === "ar" ? "أسعار واضحة بلا تعقيد" : "Clear pricing, without the noise"}</p>
          <h1 className="mt-4 font-display text-4xl font-semibold tracking-tight sm:text-5xl">{lang === "ar" ? "اختر الباقة التي تناسب حجم مطعمك" : "Choose the plan that fits your restaurant"}</h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-8 text-ink-soft">{lang === "ar" ? "ابدأ مجانًا واستكشف مزايا الباقات المتقدمة كلها لمدة 14 يومًا. بعدها يمكنك الاستمرار في المجاني أو اختيار باقة مدفوعة؛ لا حاجة لطلب ترقية قبل التسجيل." : "Start free and explore all advanced-plan features for 14 days. Then continue on Free or choose a paid plan. No upgrade request is needed before signup."}</p>
          <div className="mx-auto mt-7 inline-flex rounded-2xl border border-line bg-sand/30 p-1" role="group" aria-label={lang === "ar" ? "دورة الفوترة" : "Billing interval"}>
            <button type="button" onClick={() => setBillingInterval("monthly")} className={`rounded-xl px-4 py-2 text-sm font-medium ${billingInterval === "monthly" ? "bg-ink text-paper" : "text-muted"}`}>{lang === "ar" ? "شهري" : "Monthly"}</button>
            <button type="button" onClick={() => setBillingInterval("annual")} className={`rounded-xl px-4 py-2 text-sm font-medium ${billingInterval === "annual" ? "bg-ink text-paper" : "text-muted"}`}>{lang === "ar" ? "سنوي — شهران مجاناً" : "Annual — 2 months free"}</button>
          </div>
          <p className="mx-auto mt-4 max-w-2xl text-xs leading-6 text-muted">{lang === "ar" ? "الأسعار بالريال السعودي. لن يتم تحصيل رسوم تلقائيًا عند انتهاء التجربة. يمكنك البقاء على المجاني أو طلب الباقة المدفوعة التي تختارها لاحقًا من حسابك." : "Prices are in SAR. You will not be charged automatically when the trial ends. Stay on Free or request your chosen paid plan later from your account."}</p>
        </section>

        <section className="mx-auto grid max-w-6xl gap-4 px-5 pb-16 md:grid-cols-3 lg:pb-24">
          {COMMERCIAL_PLANS.map((plan) => {
            const name = lang === "ar" ? plan.nameAr : plan.nameEn;
            const price = getCommercialPrice(plan, billingInterval);
            const annualDiscount = getAnnualDiscountPercent(plan);
            return (
              <article key={plan.code} data-pricing-recommended-plan={plan.recommended ? "true" : undefined} className={`relative flex flex-col rounded-3xl border p-6 shadow-sm ${plan.recommended ? "border-ink bg-ink text-paper shadow-xl shadow-ink/10" : "border-line bg-paper"}`}>
                {plan.recommended ? <span className="absolute -top-3 start-5 rounded-full bg-accent px-3 py-1 text-xs font-semibold text-paper">{lang === "ar" ? "الأكثر توازناً" : "Best fit"}</span> : null}
                <div className="flex items-start justify-between gap-3"><div><h2 className="font-display text-2xl font-semibold">{name}</h2><p className={`mt-1 text-sm ${plan.recommended ? "text-paper/65" : "text-muted"}`}>{plan.code === "free" ? (lang === "ar" ? "للبداية" : "For getting started") : plan.code === "starter" ? (lang === "ar" ? "للمطاعم النامية" : "For growing restaurants") : (lang === "ar" ? "للمطاعم المتوسعة" : "For scaling restaurants")}</p></div></div>
                <div className="mt-6"><span className="font-display text-4xl font-semibold">{price === 0 ? (lang === "ar" ? "مجاناً" : "Free") : price}</span>{price > 0 ? <span className={`ms-2 text-sm ${plan.recommended ? "text-paper/65" : "text-muted"}`}>{lang === "ar" ? `ر.س / ${billingInterval === "annual" ? "سنة" : "شهر"}` : `SAR / ${billingInterval === "annual" ? "year" : "month"}`}</span> : null}</div>
                {billingInterval === "annual" && annualDiscount > 0 ? <p className={`mt-2 text-xs font-medium ${plan.recommended ? "text-paper/70" : "text-accent"}`}>{lang === "ar" ? `خصم ${annualDiscount}% سنوياً` : `${annualDiscount}% annual saving`}</p> : null}
                <div className={`mt-6 grid gap-3 border-t pt-5 text-sm ${plan.recommended ? "border-paper/15" : "border-line"}`}>
                  <Limit label={lang === "ar" ? "الفروع" : "Branches"} value={plan.maxBranches} />
                  <Limit label={lang === "ar" ? "الأصناف" : "Menu items"} value={plan.maxProducts} unlimited={plan.code === "pro"} />
                  <Limit label={lang === "ar" ? "أعضاء الفريق" : "Team members"} value={plan.maxTeamMembers} />
                </div>
                <ul className="mt-6 grid gap-3 text-sm">
                  {COMMERCIAL_PLAN_FEATURES[plan.code].map((feature) => (
                    <li key={feature.en} className="flex items-start gap-2">
                      <Check className="mt-0.5 size-4 shrink-0 text-accent" />
                      <span>{lang === "ar" ? feature.ar : feature.en}</span>
                    </li>
                  ))}
                </ul>
                <Link to="/login" search={{ mode: "signup" } as never} className={`mt-8 inline-flex h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium ${plan.recommended ? "bg-paper text-ink" : "bg-ink text-paper"}`}>
                  {lang === "ar" ? "ابدأ مجانًا · جرّب 14 يومًا" : "Start free · Try for 14 days"}
                  <ArrowUpLeft className="size-4" />
                </Link>
              </article>
            );
          })}
        </section>

        <section className="mx-auto max-w-6xl px-5 pb-16 lg:pb-24" aria-labelledby="managed-setup-title">
          <div className="grid gap-6 rounded-3xl border border-line bg-sand/30 p-6 sm:p-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
            <div>
              <p className="text-sm font-semibold text-accent">{lang === "ar" ? "خدمة إعداد مُدارة" : "Managed setup service"}</p>
              <h2 id="managed-setup-title" className="mt-2 font-display text-3xl font-semibold">{lang === "ar" ? "نجهّز منيوك عنك" : "We set up your menu for you"}</h2>
              <p className="mt-3 max-w-2xl text-sm leading-7 text-ink-soft">
                {lang === "ar"
                  ? `لا وقت لإدخال الأصناف بنفسك؟ أرسل صور منيوك الحالي أو ملفه عبر واتساب، ونسلّمك منيواً رقمياً جاهزاً للنشر خلال ${MANAGED_SETUP_TURNAROUND_HOURS} ساعة من استلام المنيو كاملاً. اطلب عرضاً وسنرد عليك بالتفاصيل قبل أي التزام.`
                  : `No time to enter items yourself? Send photos or a file of your current menu on WhatsApp, and we deliver a digital menu ready to publish within ${MANAGED_SETUP_TURNAROUND_HOURS} hours of receiving the complete menu. Request a quote and we will reply with details before any commitment.`}
              </p>
              <ul className="mt-4 grid gap-2 text-sm sm:grid-cols-3">
                {(lang === "ar"
                  ? ["أرسل صور أو ملف المنيو", "نرتّب الأصناف والأسعار", "تستلم منيواً جاهزاً للنشر"]
                  : ["Send menu photos or a file", "We organize items and prices", "Receive a publish-ready menu"]
                ).map((step) => (
                  <li key={step} className="flex items-start gap-2">
                    <Check className="mt-0.5 size-4 shrink-0 text-accent" />
                    <span>{step}</span>
                  </li>
                ))}
              </ul>
            </div>
            <a
              href={managedSetupWhatsAppUrl(lang === "ar" ? "ar" : "en")}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-ink px-6 text-sm font-medium text-paper"
            >
              <MessageCircle className="size-4" />
              {lang === "ar" ? "اطلب عرضاً عبر واتساب" : "Request a quote on WhatsApp"}
            </a>
          </div>
        </section>

        <section className="border-y border-line bg-sand/35">
          <div className="mx-auto max-w-4xl px-5 py-14 text-center">
            <h2 className="font-display text-2xl font-semibold">{lang === "ar" ? "لماذا لا نفرّق بين الثيمات والباقات؟" : "Why don't plans gate the themes?"}</h2>
            <p className="mx-auto mt-4 max-w-2xl text-sm leading-7 text-ink-soft">{lang === "ar" ? "الهوية البصرية جزء من قيمة المنصة وليست حاجزاً مصطنعاً للبيع. الباقة ترتفع عندما يكبر التشغيل: فروع أكثر، أصناف أكثر، وفريق أكبر." : "Visual identity is part of the product value, not an artificial sales gate. The plan should grow with operations: more branches, items, and team members."}</p>
          </div>
        </section>
      </main>
      <MarketingFooter />
    </div>
  );
}

function Limit({ label, value, unlimited = false }: { label: string; value: number | null; unlimited?: boolean }) {
  return <div className="flex items-center justify-between gap-3"><span className="text-muted">{label}</span><strong className="tabular">{unlimited ? ("∞") : value?.toLocaleString()}</strong></div>;
}
