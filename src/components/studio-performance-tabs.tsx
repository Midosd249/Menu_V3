import { Link } from "@tanstack/react-router";
import { useLang } from "@/lib/lang";

// Batch C (2026-12-26): one «الأداء والنصائح» home for the old growth /
// intelligence / actions / analytics / reports cluster. Tabs are plain
// links to the existing routes, so every old URL keeps working.
export type PerformanceTab = "summary" | "numbers" | "actions" | "report";

const TABS: readonly { key: PerformanceTab; to: string; label: { ar: string; en: string } }[] = [
  { key: "summary", to: "/studio/growth", label: { ar: "ملخص", en: "Summary" } },
  { key: "numbers", to: "/studio/analytics", label: { ar: "الأرقام", en: "Numbers" } },
  { key: "actions", to: "/studio/intelligence-actions", label: { ar: "وش أسوي؟", en: "What should I do?" } },
  { key: "report", to: "/studio/reports", label: { ar: "تقرير للطباعة", en: "Printable report" } },
];

export function StudioPerformanceTabs({ active }: { active: PerformanceTab }) {
  const { lang } = useLang();
  return (
    <nav aria-label={lang === "ar" ? "تبويبات الأداء والنصائح" : "Performance and tips tabs"} className="flex gap-2 overflow-x-auto pb-1 print:hidden">
      {TABS.map((tab) => (
        <Link
          key={tab.key}
          to={tab.to as never}
          aria-current={tab.key === active ? "page" : undefined}
          className={`inline-flex min-h-11 shrink-0 items-center rounded-md border px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${tab.key === active ? "border-ink bg-ink text-paper" : "border-line bg-paper text-ink-soft hover:bg-sand"}`}
        >
          {tab.label[lang]}
        </Link>
      ))}
    </nav>
  );
}
