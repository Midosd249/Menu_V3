import { MenuunLogo } from "@/components/menuun-logo";
import type { MenuReport } from "@/lib/menu/reports";
import type { AnalyticsTop } from "@/lib/menu/types";

/*
 * Professional Menuun report presentation (screen + print).
 * Styling contract: src/report-print.css owns an explicit --rpt-* palette
 * for light/dark/print. Never use the flipping ink/paper utilities here —
 * in dark chrome they invert and produced cream-on-cream text (1.00:1).
 * All numbers come from the real MenuReport payload; derived rates guard
 * against zero denominators and are labelled as recorded-activity signals.
 */

type Lang = "ar" | "en";

const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : null);
const clamp100 = (v: number) => Math.max(0, Math.min(100, v));

function fmtDate(value: string | Date, lang: Lang, withTime = false) {
  try {
    const date = value instanceof Date ? value : new Date(value);
    const day = new Intl.DateTimeFormat(lang === "ar" ? "ar-SA-u-nu-latn-ca-gregory" : "en-SA", {
      dateStyle: "medium",
      timeZone: "Asia/Riyadh",
    }).format(date);
    if (!withTime) return day;
    const time = new Intl.DateTimeFormat(lang === "ar" ? "ar-SA-u-nu-latn" : "en-SA", {
      timeStyle: "short",
      timeZone: "Asia/Riyadh",
    }).format(date);
    return `${day} · ${time}`;
  } catch {
    return String(value);
  }
}

export function MenuReportView({ report, lang }: { report: MenuReport; lang: Lang }) {
  const ar = lang === "ar";
  const name = ar ? report.tenantNameAr : report.tenantNameEn || report.tenantNameAr;
  const a = report.analytics;
  const generated = new Date(report.generatedAt);
  const periodStart = new Date(generated.getTime() - (report.rangeDays - 1) * 86_400_000);
  const viewsPerVisit = a.visits > 0 ? (a.productViews / a.visits).toFixed(1) : null;
  const whatsappRate = pct(a.whatsappClicks, a.visits);
  const qrRate = pct(a.qrScans, a.visits);
  const langTotal = a.langAr + a.langEn;
  const insights = report.advisor.insights.slice(0, 4);
  const actions = report.advisor.actions.slice(0, 6);
  const findings = [
    { label: ar ? "صور ناقصة" : "Missing images", value: report.missingImages },
    { label: ar ? "وصف عربي ناقص" : "Missing Arabic descriptions", value: report.missingDescriptions },
    { label: ar ? "محتوى إنجليزي ناقص" : "Missing English content", value: report.missingEnglish },
    { label: ar ? "أصناف غير متاحة" : "Unavailable products", value: report.unavailableProducts },
    { label: ar ? "أصناف بلا تصنيف" : "Uncategorized products", value: report.uncategorizedProducts },
  ];

  return (
    <article className="menuun-report rpt-root grid gap-5" aria-label={ar ? "تقرير أداء القائمة" : "Menu performance report"}>
      {/* Brand header — also the printed report masthead */}
      <header className="rpt-card flex flex-wrap items-center justify-between gap-4 p-5 md:p-6">
        <div className="flex items-center gap-4">
          <span className="rpt-logo-plate"><MenuunLogo lang={lang} className="h-10 w-auto max-w-[10rem]" /></span>
          <div>
            <h2 className="font-display text-xl font-bold leading-tight md:text-2xl">
              {ar ? "تقرير أداء القائمة" : "Menu performance report"}
            </h2>
            <p className="rpt-muted text-sm">{name}</p>
          </div>
        </div>
        <div className="grid gap-1 text-sm">
          <span className="rpt-chip">
            {ar
              ? `الفترة: آخر ${report.rangeDays} أيام (${fmtDate(periodStart, lang)} – ${fmtDate(generated, lang)})`
              : `Period: last ${report.rangeDays} days (${fmtDate(periodStart, lang)} – ${fmtDate(generated, lang)})`}
          </span>
          <span className="rpt-muted text-xs">
            {ar ? `أُنشئ في ${fmtDate(report.generatedAt, lang, true)} (بتوقيت الرياض)` : `Generated ${fmtDate(report.generatedAt, lang, true)} (Asia/Riyadh)`}
          </span>
        </div>
      </header>

      {/* Health hero */}
      <section className="rpt-hero p-6 md:p-8">
        <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="min-w-0">
            <p className="rpt-kicker" style={{ color: "inherit" }}>
              <span className="rpt-hero-accent">{ar ? "صحة القائمة" : "Menu health"}</span>
            </p>
            <h3 className="mt-2 max-w-2xl font-display text-2xl font-bold leading-snug md:text-3xl">
              {ar ? report.health.headlineAr : report.health.headlineEn}
            </h3>
            <p className="rpt-hero-muted mt-2 max-w-2xl text-sm leading-6">
              {ar
                ? `جاهزية المحتوى ${report.readiness} من 100 · ${report.availableProducts} من ${report.totalProducts} صنفًا متاحًا · ${report.categories} تصنيفًا.`
                : `Content readiness ${report.readiness}/100 · ${report.availableProducts} of ${report.totalProducts} products available · ${report.categories} categories.`}
            </p>
          </div>
          <div className="rpt-score-ring grid size-32 shrink-0 place-items-center text-center">
            <div>
              <div className="font-display text-5xl font-bold tabular" data-qa="score">{report.health.score}</div>
              <div className="rpt-hero-muted text-xs" data-qa="score-label">{ar ? "من 100" : "/ 100"}</div>
            </div>
          </div>
        </div>
        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          <SubScore label={ar ? "المحتوى" : "Content"} value={report.health.contentScore} />
          <SubScore label={ar ? "العرض" : "Presentation"} value={report.health.presentationScore} />
          <SubScore label={ar ? "التشغيل" : "Operations"} value={report.health.operationsScore} />
        </div>
      </section>

      {/* KPIs */}
      <section className="rpt-kpi-grid grid grid-cols-2 gap-3 lg:grid-cols-3" aria-label={ar ? "المؤشرات الرئيسية" : "Key metrics"}>
        <Kpi label={ar ? "الزيارات" : "Visits"} value={a.visits} note={ar ? `${a.uniqueSessions} جلسة فريدة` : `${a.uniqueSessions} unique sessions`} />
        <Kpi label={ar ? "مشاهدات المنتجات" : "Product views"} value={a.productViews} note={viewsPerVisit ? (ar ? `${viewsPerVisit} مشاهدة لكل زيارة` : `${viewsPerVisit} views per visit`) : undefined} />
        <Kpi label={ar ? "مسح QR" : "QR scans"} value={a.qrScans} note={qrRate !== null ? (ar ? `${qrRate}٪ من الزيارات` : `${qrRate}% of visits`) : undefined} />
        <Kpi label={ar ? "نقرات واتساب" : "WhatsApp clicks"} value={a.whatsappClicks} note={whatsappRate !== null ? (ar ? `${whatsappRate}٪ من الزيارات` : `${whatsappRate}% of visits`) : undefined} />
        <Kpi label={ar ? "الأصناف المتاحة" : "Available products"} value={report.availableProducts} note={ar ? `من أصل ${report.totalProducts}` : `of ${report.totalProducts}`} />
        <Kpi label={ar ? "جاهزية المحتوى" : "Content readiness"} value={report.readiness} suffix={ar ? " / 100" : "/100"} note={ar ? "صور وأوصاف ومحتوى إنجليزي" : "Images, descriptions, English"} />
      </section>

      {/* Period metrics table */}
      <Section kicker={ar ? "مؤشرات الفترة" : "Period metrics"} title={ar ? "النشاط المسجل بالأرقام" : "Recorded activity in numbers"}>
        <div className="rpt-table-wrap">
          <table className="rpt-table">
            <thead>
              <tr>
                <th scope="col">{ar ? "المؤشر" : "Metric"}</th>
                <th scope="col">{ar ? "القيمة" : "Value"}</th>
                <th scope="col">{ar ? "قراءة سريعة" : "Reading"}</th>
              </tr>
            </thead>
            <tbody>
              <MetricRow label={ar ? "الزيارات" : "Visits"} value={a.visits} note={ar ? `${a.uniqueSessions} جلسة فريدة` : `${a.uniqueSessions} unique sessions`} />
              <MetricRow label={ar ? "مشاهدات المنتجات" : "Product views"} value={a.productViews} note={viewsPerVisit ? (ar ? `${viewsPerVisit} لكل زيارة` : `${viewsPerVisit} per visit`) : "—"} />
              <MetricRow label={ar ? "مسح QR" : "QR scans"} value={a.qrScans} note={qrRate !== null ? `${qrRate}٪` : "—"} />
              <MetricRow label={ar ? "نقرات واتساب" : "WhatsApp clicks"} value={a.whatsappClicks} note={whatsappRate !== null ? `${whatsappRate}٪` : "—"} />
              {langTotal > 0 ? (
                <MetricRow
                  label={ar ? "لغة التصفح (عربي / إنجليزي)" : "Browsing language (AR / EN)"}
                  value={`${a.langAr} / ${a.langEn}`}
                  note={ar ? `${pct(a.langAr, langTotal)}٪ عربي` : `${pct(a.langAr, langTotal)}% Arabic`}
                />
              ) : null}
            </tbody>
          </table>
        </div>
        {a.series.length > 1 ? (
          <div className="rpt-table-wrap mt-4">
            <table className="rpt-table">
              <caption className="rpt-muted pb-2 text-sm font-semibold">{ar ? "النشاط اليومي" : "Daily activity"}</caption>
              <thead>
                <tr>
                  <th scope="col">{ar ? "اليوم" : "Day"}</th>
                  <th scope="col">{ar ? "الزيارات" : "Visits"}</th>
                  <th scope="col">{ar ? "مشاهدات المنتجات" : "Product views"}</th>
                </tr>
              </thead>
              <tbody>
                {a.series.map((point) => (
                  <tr key={point.day}>
                    <td>{fmtDate(point.day, lang)}</td>
                    <td className="rpt-num">{point.visits}</td>
                    <td className="rpt-num">{point.views}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </Section>

      {/* Top products / categories / branches */}
      {a.topProducts.length ? (
        <TopTable
          kicker={ar ? "الأكثر مشاهدة" : "Most viewed"}
          title={ar ? "الأصناف الأعلى مشاهدة" : "Top viewed products"}
          rows={a.topProducts}
          total={a.productViews}
          lang={lang}
          countLabel={ar ? "المشاهدات" : "Views"}
        />
      ) : null}
      {a.byCategory.length ? (
        <TopTable
          kicker={ar ? "حسب التصنيف" : "By category"}
          title={ar ? "المشاهدات حسب التصنيف" : "Views by category"}
          rows={a.byCategory}
          total={a.productViews}
          lang={lang}
          countLabel={ar ? "المشاهدات" : "Views"}
        />
      ) : null}
      {a.byBranch.length > 1 ? (
        <TopTable
          kicker={ar ? "حسب الفرع" : "By branch"}
          title={ar ? "النشاط حسب الفرع" : "Activity by branch"}
          rows={a.byBranch}
          total={a.byBranch.reduce((sum, row) => sum + row.count, 0)}
          lang={lang}
          countLabel={ar ? "النشاط" : "Activity"}
        />
      ) : null}

      {/* Content status */}
      <Section kicker={ar ? "حالة المحتوى" : "Content status"} title={ar ? `جاهزية ${report.readiness} من 100` : `${report.readiness}/100 readiness`}>
        <div className="rpt-table-wrap">
          <table className="rpt-table">
            <thead>
              <tr>
                <th scope="col">{ar ? "الفحص" : "Check"}</th>
                <th scope="col">{ar ? "العدد" : "Count"}</th>
                <th scope="col">{ar ? "الحالة" : "Status"}</th>
              </tr>
            </thead>
            <tbody>
              {findings.map((finding) => (
                <tr key={finding.label}>
                  <td>{finding.label}</td>
                  <td className="rpt-num">{finding.value}</td>
                  <td>
                    {finding.value === 0 ? (
                      <span className="rpt-chip rpt-chip-good">{ar ? "سليم" : "OK"}</span>
                    ) : (
                      <span className="rpt-chip rpt-chip-warn">{ar ? "يحتاج إجراء" : "Needs action"}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      {/* Data signals */}
      <Section
        kicker={ar ? "إشارات البيانات" : "Data signals"}
        title={ar ? "ما الذي تخبرنا به البيانات؟" : "What the data is telling you"}
        intro={
          ar
            ? "هذه الإشارات تصف النشاط المسجل فقط ولا تستنتج مبيعات أو أرباحًا غير موجودة في البيانات."
            : "These signals describe recorded activity only and do not infer sales or profit that is not present in the data."
        }
      >
        {insights.length ? (
          <div className="grid gap-3 md:grid-cols-2">
            {insights.map((item) => (
              <article key={item.key} className="rpt-card rpt-card-soft rpt-avoid-break min-w-0 p-4">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="font-semibold leading-6">{ar ? item.titleAr : item.titleEn}</h3>
                  <Priority priority={item.priority} lang={lang} />
                </div>
                <p className="rpt-muted mt-2 text-sm leading-6">
                  <strong>{ar ? "الدليل: " : "Evidence: "}</strong>
                  {ar ? item.evidenceAr : item.evidenceEn}
                </p>
                <p className="rpt-muted mt-1 text-sm leading-6">{ar ? item.interpretationAr : item.interpretationEn}</p>
              </article>
            ))}
          </div>
        ) : (
          <Empty text={ar ? "لا توجد إشارات تحليلية كافية في الفترة المحددة." : "There are not enough analytical signals in the selected period."} />
        )}
      </Section>

      {/* Action plan */}
      <Section kicker={ar ? "خطة العمل" : "Action plan"} title={ar ? "توصيات عملية مرتبة بالأولوية" : "Practical recommendations, in priority order"}>
        {actions.length ? (
          <ol className="grid gap-3">
            {actions.map((item, index) => (
              <li key={item.key} className="rpt-card rpt-avoid-break flex min-w-0 gap-3 p-4">
                <span className="rpt-step-num" aria-hidden="true">{index + 1}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold leading-6">{ar ? item.titleAr : item.titleEn}</h3>
                    <Priority priority={item.priority} lang={lang} />
                  </div>
                  <p className="rpt-muted mt-1 text-sm leading-6">{ar ? item.reasonAr : item.reasonEn}</p>
                  <p className="rpt-accent mt-2 text-xs font-bold">{ar ? item.metricAr : item.metricEn}</p>
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <Empty text={ar ? "لا توجد توصيات قابلة للتنفيذ حاليًا." : "There are no actionable recommendations right now."} />
        )}
      </Section>

      <footer className="rpt-card rpt-card-soft p-4 text-sm leading-6">
        <p className="rpt-muted">
          {ar
            ? "ملاحظة البيانات: يعتمد هذا التقرير فقط على البيانات المسجلة والمتاحة في الحساب خلال الفترة المذكورة. المؤشرات السلوكية (زيارات، مشاهدات، نقرات) ليست إثباتًا للمبيعات أو الأرباح أو رضا العملاء."
            : "Data note: this report uses only recorded account data for the stated period. Behavioral signals (visits, views, clicks) do not prove sales, profitability, or customer satisfaction."}
        </p>
        <p className="rpt-print-only rpt-muted mt-2 text-xs">
          {ar ? `Menuun · menuun.com · ${name} · أُنشئ في ${fmtDate(report.generatedAt, lang, true)}` : `Menuun · menuun.com · ${name} · Generated ${fmtDate(report.generatedAt, lang, true)}`}
        </p>
      </footer>
    </article>
  );
}

function Section({ kicker, title, intro, children }: { kicker: string; title: string; intro?: string; children: React.ReactNode }) {
  return (
    <section className="rpt-card rpt-section grid gap-4 p-5 md:p-6">
      <div>
        <p className="rpt-kicker">{kicker}</p>
        <h2 className="mt-1 font-display text-xl font-bold md:text-2xl">{title}</h2>
        {intro ? <p className="rpt-muted mt-1 text-sm leading-6">{intro}</p> : null}
      </div>
      {children}
    </section>
  );
}

function SubScore({ label, value }: { label: string; value: number }) {
  return (
    <div className="rpt-subscore p-3">
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="rpt-hero-muted">{label}</span>
        <span className="font-bold tabular">{value}</span>
      </div>
      <div className="rpt-bar-track mt-2 h-1.5" aria-hidden="true">
        <div className="rpt-bar-fill" style={{ width: `${clamp100(value)}%` }} />
      </div>
    </div>
  );
}

function Kpi({ label, value, suffix, note }: { label: string; value: number; suffix?: string; note?: string }) {
  return (
    <div className="rpt-card p-4">
      <p className="rpt-muted text-xs font-semibold">{label}</p>
      <p className="mt-1 font-display text-3xl font-bold tabular">
        {value}
        {suffix ? <span className="rpt-muted text-base font-semibold">{suffix}</span> : null}
      </p>
      {note ? <p className="rpt-muted mt-1 text-xs">{note}</p> : null}
    </div>
  );
}

function MetricRow({ label, value, note }: { label: string; value: number | string; note: string }) {
  return (
    <tr>
      <td>{label}</td>
      <td className="rpt-num">{value}</td>
      <td className="rpt-muted">{note}</td>
    </tr>
  );
}

function TopTable({ kicker, title, rows, total, lang, countLabel }: { kicker: string; title: string; rows: AnalyticsTop[]; total: number; lang: Lang; countLabel: string }) {
  const ar = lang === "ar";
  const sorted = [...rows].sort((x, y) => y.count - x.count).slice(0, 10);
  return (
    <Section kicker={kicker} title={title}>
      <div className="rpt-table-wrap">
        <table className="rpt-table">
          <thead>
            <tr>
              <th scope="col">#</th>
              <th scope="col">{ar ? "الاسم" : "Name"}</th>
              <th scope="col">{countLabel}</th>
              <th scope="col">{ar ? "الحصة" : "Share"}</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((row, index) => {
              const share = pct(row.count, total);
              return (
                <tr key={row.id}>
                  <td className="rpt-num">{index + 1}</td>
                  <td>{ar ? row.nameAr : row.nameEn || row.nameAr}</td>
                  <td className="rpt-num">{row.count}</td>
                  <td>
                    <span className="rpt-share">
                      <span className="rpt-bar-track" aria-hidden="true">
                        <span className="rpt-bar-fill block h-full" style={{ width: `${clamp100(share ?? 0)}%` }} />
                      </span>
                      <span className="rpt-num">{share !== null ? `${share}٪` : "—"}</span>
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

function Priority({ priority, lang }: { priority: "high" | "medium" | "low"; lang: Lang }) {
  const ar = lang === "ar";
  const label = priority === "high" ? (ar ? "أولوية عالية" : "High priority") : priority === "medium" ? (ar ? "متوسطة" : "Medium") : ar ? "منخفضة" : "Low";
  return <span className={`rpt-chip shrink-0 ${priority === "high" ? "rpt-chip-accent" : ""}`}>{label}</span>;
}

function Empty({ text }: { text: string }) {
  return <div className="rpt-muted rounded-2xl border border-dashed p-5 text-sm" style={{ borderColor: "var(--rpt-line)" }}>{text}</div>;
}
