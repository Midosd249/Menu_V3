import { useEffect, useMemo, useRef, useState } from "react";
import { CornerDownLeft, LayoutGrid, Search, Tag, UtensilsCrossed, X } from "lucide-react";
import { filterStudioSearch, type StudioSearchEntry } from "@/lib/menu/studio-search";
import { cn } from "@/lib/utils";

const KIND_ICON = { page: LayoutGrid, product: UtensilsCrossed, category: Tag } as const;
const KIND_LABEL = {
  page: { ar: "صفحة", en: "Page" },
  product: { ar: "صنف", en: "Item" },
  category: { ar: "تصنيف", en: "Category" },
} as const;

export function StudioGlobalSearch({
  entries,
  lang,
  onNavigate,
}: {
  entries: readonly StudioSearchEntry[];
  lang: "ar" | "en";
  onNavigate: (entry: StudioSearchEntry) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const results = useMemo(() => filterStudioSearch(entries, query), [entries, query]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((value) => !value);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIndex(0);
      // Focus after the dialog paints.
      const timer = window.setTimeout(() => inputRef.current?.focus(), 30);
      return () => window.clearTimeout(timer);
    }
  }, [open ]);

  useEffect(() => setActiveIndex(0), [query]);

  const choose = (entry: StudioSearchEntry) => {
    setOpen(false);
    onNavigate(entry);
  };

  return (
    <>
      <button
        type="button"
        data-studio-global-search
        onClick={() => setOpen(true)}
        aria-label={lang === "ar" ? "بحث في الاستوديو" : "Search Studio"}
        className="inline-flex h-11 items-center gap-2 rounded-xl border border-line bg-paper px-3 text-sm text-muted hover:bg-sand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Search className="size-4 shrink-0" aria-hidden="true" />
        <span className="hidden md:inline">{lang === "ar" ? "ابحث في الاستوديو…" : "Search Studio…"}</span>
        <kbd className="hidden rounded border border-line bg-sand/60 px-1.5 py-0.5 text-[10px] font-medium text-muted lg:inline" dir="ltr">
          Ctrl K
        </kbd>
      </button>

      {open ? (
        <div className="fixed inset-0 z-[70] flex items-start justify-center bg-ink/40 p-3 pt-[8dvh]" role="presentation" onClick={() => setOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label={lang === "ar" ? "بحث في الاستوديو" : "Search Studio"}
            className="w-full max-w-xl overflow-hidden rounded-2xl border border-line bg-paper shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center gap-2 border-b border-line px-4">
              <Search className="size-4 shrink-0 text-muted" aria-hidden="true" />
              <input
                ref={inputRef}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") setOpen(false);
                  if (event.key === "ArrowDown") {
                    event.preventDefault();
                    setActiveIndex((index) => Math.min(index + 1, results.length - 1));
                  }
                  if (event.key === "ArrowUp") {
                    event.preventDefault();
                    setActiveIndex((index) => Math.max(index - 1, 0));
                  }
                  if (event.key === "Enter" && results[activeIndex]) {
                    event.preventDefault();
                    choose(results[activeIndex]);
                  }
                }}
                placeholder={lang === "ar" ? "ابحث عن صفحة، صنف أو تصنيف…" : "Search pages, items or categories…"}
                aria-label={lang === "ar" ? "بحث في الاستوديو" : "Search Studio"}
                className="h-12 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted"
              />
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={lang === "ar" ? "إغلاق البحث" : "Close search"}
                className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-sand"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
            <ul className="max-h-[55dvh] overflow-auto p-2" role="listbox" aria-label={lang === "ar" ? "نتائج البحث" : "Search results"}>
              {results.map((entry, index) => {
                const Icon = KIND_ICON[entry.kind];
                const title = lang === "ar" ? entry.titleAr : entry.titleEn || entry.titleAr;
                const subtitle = lang === "ar" ? entry.subtitleAr : entry.subtitleEn || entry.subtitleAr;
                return (
                  <li key={entry.id}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={index === activeIndex}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => choose(entry)}
                      className={cn(
                        "flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-start",
                        index === activeIndex ? "bg-sand" : "hover:bg-sand/60",
                      )}
                    >
                      <Icon className="size-4 shrink-0 text-muted" aria-hidden="true" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{title}</span>
                        {subtitle ? <span className="block truncate text-xs text-muted">{subtitle}</span> : null}
                      </span>
                      <span className="shrink-0 rounded-full border border-line px-2 py-0.5 text-[10px] text-muted">
                        {KIND_LABEL[entry.kind][lang]}
                      </span>
                      {index === activeIndex ? <CornerDownLeft className="size-3.5 shrink-0 text-muted" aria-hidden="true" /> : null}
                    </button>
                  </li>
                );
              })}
              {!results.length ? (
                <li className="px-3 py-8 text-center text-sm text-muted">
                  {lang === "ar" ? "لا نتائج مطابقة. جرّب كلمة أخرى." : "No matching results. Try another word."}
                </li>
              ) : null}
            </ul>
          </div>
        </div>
      ) : null}
    </>
  );
}
