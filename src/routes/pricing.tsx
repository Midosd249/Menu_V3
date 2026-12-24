import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Check, ArrowUpLeft, MessageCircle } from "lucide-react";
import { LangToggle } from "@/components/lang-toggle";
import { ThemeToggle } from "@/components/theme-toggle";
import { MarketingFooter } from "@/components/marketing-footer";
import { MenuunLogo } from "@/components/menuun-logo";
import { useLang } from "@/lib/lang";
import { COMMERCIAL_PLAN_FEATURES, COMMERCIAL_PLANS, getAnnualDiscountPercent, getCommercialPrice, type BillingInterval } from "@/lib/menu/commercial-catalog";
import { MANAGED_SETUP_TURNAROUND_HOURS, managedSetupWhatsAppUrl } from "@/lib/menu/managed-setup";
import { trackMarketingEvent } from "@/lib/menu/marketing-funnel";

export const Route = createFileRoute("/pricing")({
  head: ({ matches }) => {
    const search = matches[matches.length - 1]?.search as Record<string, unknown> | undefined;
    const en = search?.lang === "en";
    return {
      meta: [
        { title: en ? "Pricing | Menuun" : "الأسعار | Menuun" },
        { name: "description", content: en ? "Clear SAR pricing for Menuun digital menus: start free with a full 14-day trial, no automatic charge, and an optional managed setup ready within 48 hours." : "أسعار واضحة بالريال لمنيو Menuun الرقمي: ابدأ مجاناً بتجربة كاملة 14 يوماً دون تحصيل تلقائي، وإعداد مُدار اختياري جاهز خلال 48 ساعة." },
      ],
    };
  },
  component: Pricing,
});

function Pricing() {
  const { lang } = useLang();
  useEffect(() => {
    trackMarketingEvent({ event: "page_view", page: "pricing", lang });
    // Once per mount; language switches are not new visits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [billingInterval, setBillingInterval] = useState<BillingInterval>("monthly");
  return (
    <div data-platform-chrome data-pricing-page className="min-h-dvh bg-paper text-ink">
      <header className="sticky top-0 z-30 border-b border-line/70 bg-paper/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4">
          <Link to="/" aria-label={lang === "ar" ? "Menuun — الصفحة الرئيسية" : "Menuun — home"}><MenuunLogo lang={lang} decorative className="h-9 w-auto sm:h-10" /></Link>
          <div className="flex items-center gap-2"><ThemeToggle /><LangToggle /><Link to="/login" search={{ mode: "signup" } as never} className="inline-flex h-10 items-center rounded-xl bg-ink px-3 text-sm text-paper sm:px-4">{lang === "ar" ? "ابدأ الآن" : "Get started"}</Link></div>
        </div>
      </header>

      <main>
        <section className="mx-auto max-w-4xl px-5 pb-10 pt-14 text-center lg:pt-20">
          <p className="text-sm font-semibold text-accent">{lang === "ar" ? "أسعار واضحة بلا تعقيد" : "Clear pricing, without the noise"}</p>
          <h1 className="mt-4 font-display text-4xl font-semibold tracking-tight sm:text-5xl">{lang === "ar" ? "اختر الباقة التي تناسب حجم مطعمك" : "Choose the plan that fits your restaurant"}</h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-8 text-ink-soft">{lang === "ar" ? "ابدأ مجانًا واستكشف مزايا الباقات المتقدمة كلها لمدة 14 يومًا. بعدها يمكنك الاستمرار في المجاني أو اختيار باقة مدفوعة؛ لا حاجة لطلب ترقية قبل التسجيل." : "Start free and explore all advanced-plan features for 14 days. Then continue on Free or choose a paid plan. No upgrade request is needed before signup."}</p>
          <div className="mx-auto mt-7 inline-flex rounded-2xl border border-line bg-sand/30 p-1" role="group" aria-label={lang === "ar" ? "دورة الفوترة" : "Billing interval"}>
            <button type="button" aria-pressed={billingInterval === "monthly"} onClick={() => setBillingInterval("monthly")} className={`min-h-11 rounded-xl px-4 py-2 text-sm font-medium ${billingInterval === "monthly" ? "bg-ink text-paper" : "text-muted"}`}>{lang === "ar" ? "شهري" : "Monthly"}</button>
            <button type="button" aria-pressed={billingInterval === "annual"} onClick={() => setBillingInterval("annual")} className={`min-h-11 rounded-xl px-4 py-2 text-sm font-medium ${billingInterval === "annual" ? "bg-ink text-paper" : "text-muted"}`}>{lang === "ar" ? "سنوي — شهران مجاناً" : "Annual — 2 months free"}</button>
          </div>
          <p className="mx-auto mt-4 max-w-2xl text-xs leading-6 text-muted">{lang === "ar" ? "الأسعار بالريال السعودي كما هي معروضة. الترقية تتم يدوياً عبر واتساب، ويُؤكَّد معك المبلغ النهائي — بما فيه أي ضريبة قيمة مضافة تنطبق — قبل أي دفع، ولن يتم تحصيل أي رسوم تلقائيًا عند انتهاء التجربة." : "Prices are shown in SAR. Upgrades are arranged manually on WhatsApp, and the final amount — including any VAT that applies — is confirmed with you before any payment. Nothing is charged automatically when the trial ends."}</p>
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
                <Link to="/login" search={{ mode: "signup", plan: plan.code } as never} className={`mt-8 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium ${plan.recommended ? "bg-paper text-ink" : "bg-ink text-paper"}`}>
                  {lang === "ar" ? `ابدأ مجانًا · جرّب 14 يومًا` : "Start free · Try for 14 days"}
                  <ArrowUpLeft className="size-4" />
                </Link>
              </article>
            );
          })}
        </section>

        <section id="managed-setup" className="mx-auto max-w-6xl scroll-mt-24 px-5 pb-16 lg:pb-24" aria-labelledby="managed-setup-title">
          <div className="grid gap-6 rounded-3xl border border-line bg-sand/30 p-6 sm:p-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
            <div>
              <p className="text-sm font-semibold text-accent">{lang === "ar" ? "خدمة إعداد مُدارة" : "Managed setup service"}</p>
              <h2 id="managed-setup-title" className="mt-2 font-display text-3xl font-semibold">{lang === "ar" ? "نجهّز منيوك عنك" : "We set up your menu for you"}</h2>
              <p className="mt-3 max-w-2xl text-sm leading-7 text-ink-soft">
                {lang === "ar"
                  ? `لا وقت لإدخال الأصناف بنفسك؟ أرسل صور منيوك الحالي أو ملفه عبر واتساب، ونسلّمك منيواً رقمياً جاهزاً للنشر خلال ${MANAGED_SETUP_TURNAROUND_HOURS} ساعة من استلام المنيو كاملاً. اطلب عرضاً وسنرد عليك بالتفاصيل قبل أي التزام.`
                  : `No time to enter items yourself? Send photos or a file of your current menu on WhatsApp, and we deliver a digital menu ready to publish within ${MANAGED_SETUP_TURNAROUND_HOURS} hours of receiving the complete menu. Request a quote and we will reply with details before any commitment.`}
              </p>
              <div className="mt-5 grid gap-5 text-sm sm:grid-cols-2">
                <div>
                  <h3 className="font-semibold">{lang === "ar" ? "ما نجهّزه لك" : "What we prepare for you"}</h3>
                  <ul className="mt-2 grid gap-2">
                    {(lang === "ar"
                      ? ["إدخال أصناف منيوك وأسعارها كما أرسلتها", "ترتيبها في تصنيفات واضحة للضيف", "منيو رقمي جاهز للنشر بتصميم تختاره", `التسليم خلال ${MANAGED_SETUP_TURNAROUND_HOURS} ساعة من استلام المنيو كاملاً`]
                      : ["Entering your menu items and prices as sent", "Organizing them into clear guest-facing categories", "A publish-ready digital menu in a theme you choose", `Delivery within ${MANAGED_SETUP_TURNAROUND_HOURS} hours of receiving the complete menu`]
                    ).map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <Check className="mt-0.5 size-4 shrink-0 text-accent" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 className="font-semibold">{lang === "ar" ? "ما نحتاجه منك" : "What we need from you"}</h3>
                  <ul className="mt-2 grid gap-2">
                    {(lang === "ar"
                      ? ["صور واضحة أو ملف لمنيوك الحالي كاملاً بالأسعار", "مراجعتك للمنيو قبل نشره واعتمادك له", "أي إضافات خارج المنيو المرسل — كفروع إضافية أو تعديلات لاحقة — تُتفق عليها في العرض قبل البدء"]
                      : ["Clear photos or a file of your complete current menu with prices", "Your review and approval before publishing", "Anything beyond the menu you send — extra branches or later changes — is agreed in the quote before we start"]
                    ).map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <Check className="mt-0.5 size-4 shrink-0 text-accent" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
              <p className="mt-4 text-xs leading-6 text-muted">{lang === "ar" ? "السعر لا يُعرض هنا لأنه يعتمد على حجم منيوك: اطلب عرضاً وسنرد بالسعر والمدة قبل أي التزام، ولا تدفع شيئاً قبل موافقتك على العرض." : "No price is shown here because it depends on your menu size: request a quote and we reply with price and timing before any commitment, and you pay nothing before approving the quote."}</p>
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


        <section className="mx-auto max-w-4xl px-5 pb-16 lg:pb-24" aria-labelledby="pricing-faq-title">
          <h2 id="pricing-faq-title" className="text-center font-display text-3xl font-semibold">{lang === "ar" ? "أسئلة الأسعار والتجربة" : "Pricing & trial questions"}</h2>
          <div className="mt-8 grid gap-4">
            {[
              {
                qAr: "هل الأسعار شاملة ضريبة القيمة المضافة؟",
                qEn: "Do prices include VAT?",
                aAr: "الأسعار معروضة بالريال السعودي، والترقية إلى باقة مدفوعة تتم يدوياً عبر واتساب لا بتحصيل تلقائي. قبل أي دفع نؤكد معك المبلغ النهائي كاملاً — بما فيه أي ضريبة قيمة مضافة تنطبق على اشتراكك — فلا تدفع مبلغاً لم يُتفق عليه مسبقاً.",
                aEn: "Prices are shown in SAR, and upgrading to a paid plan is arranged manually on WhatsApp, never by automatic charge. Before any payment we confirm the full final amount with you — including any VAT that applies to your subscription — so you never pay an amount that was not agreed in advance.",
              },
              {
                qAr: "ماذا يحدث لمنيوي وأصنافي عند انتهاء التجربة المجانية؟",
                qEn: "What happens to my menu and items when the free trial ends?",
                aAr: "لا يُحذف شيء ولا يُخفى: يبقى منيوك منشوراً كما هو وتبقى كل أصنافك وفروعك ظاهرة للضيوف وقابلة للتعديل، وتعود حسابك تلقائياً إلى حدود الباقة المجانية (حتى 20 صنفاً وفرع واحد وعضوين). الحدود تمنع فقط إضافة أصناف أو فروع أو أعضاء جدد فوق الحد حتى ترقّي؛ فلو أنشأت 300 صنف أثناء التجربة تبقى كلها منشورة، لكنك لن تضيف صنفاً جديداً حتى تختار باقة مدفوعة أو تنقص العدد. ولا يوجد تحصيل تلقائي أبداً.",
                aEn: "Nothing is deleted or hidden: your menu stays published exactly as it is, and all your items and branches stay visible to guests and editable. Your account returns automatically to Free-plan limits (up to 20 items, 1 branch, 2 members). Those limits only block adding new items, branches or members above the limit until you upgrade — so 300 items created during the trial all stay published, but you cannot add another until you choose a paid plan or reduce the count. There is never an automatic charge.",
              },
              {
                qAr: "ما «ذكاء القائمة» و«ذكاء المالك» وإدارة علاقات الضيوف (CRM)؟",
                qEn: "What are Menu Intelligence, Owner Intelligence and CRM?",
                aAr: "«ذكاء القائمة» (Menu Intelligence) يفحص منيوك ويعطيك ملاحظات عملية: أصناف بلا صور أو أوصاف، وأصنافك الأكثر مشاهدة، وما يحتاج تحسيناً. «ذكاء المالك» (Owner Intelligence) ملخص قصير لما يحدث في منيوك وما يستحق إجراءً منك. وإدارة علاقات الضيوف (CRM) تجمع ملاحظات ضيوفك وتساعدك على حملات الاحتفاظ بهم بدل التعامل مع كل زبون من الصفر.",
                aEn: "Menu Intelligence checks your menu and gives practical notes: items without photos or descriptions, your most-viewed items, and what needs improving. Owner Intelligence is a short summary of what is happening in your menu and what deserves your action. Guest relationships (CRM) collects your guests' feedback and helps you run retention campaigns instead of starting from zero with every customer.",
              },
              {
                qAr: "لمن تناسب باقة «احترافي» مقابل «نمو»؟",
                qEn: "Who is Pro for, compared with Growth?",
                aAr: "«نمو» تكفي مطعماً واحداً بفروع قليلة: حتى 300 صنف و3 فروع و10 أعضاء مع التحليلات والذكاء وإدارة الضيوف. «احترافي» لمن تجاوز ذلك: أصناف غير محدودة و10 فروع و25 عضواً وتحليلات موحدة عبر الفروع وأولوية في الدعم. وكل التصاميم الخمسة متاحة في كل الباقات، حتى المجانية.",
                aEn: "Growth fits a single restaurant with few branches: up to 300 items, 3 branches and 10 members, with analytics, intelligence and guest tools. Pro is for beyond that: unlimited items, 10 branches, 25 members, cross-branch analytics and priority support. All five themes are included in every plan, including Free.",
              },
            ].map((item) => (
              <article key={item.qEn} className="rounded-2xl border border-line bg-paper p-5 text-start">
                <h3 className="font-semibold">{lang === "ar" ? item.qAr : item.qEn}</h3>
                <p className="mt-2 text-sm leading-7 text-ink-soft">{lang === "ar" ? item.aAr : item.aEn}</p>
              </article>
            ))}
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
