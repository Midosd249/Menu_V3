import type { TemplateFamily, ThemeDefinition, ThemeKey } from "./types.ts";

const baseTokens = {
  colors: {
    background: "#f8f5ef",
    foreground: "#171411",
    surface: "#ffffff",
    surfaceMuted: "#f1ece3",
    border: "#ded6ca",
    primary: "#171411",
    primaryForeground: "#ffffff",
    accent: "#8f4e32",
    accentForeground: "#ffffff",
    muted: "#756e66",
    mutedForeground: "#756e66",
  },
  typography: {
    displayFont: "var(--font-display)",
    bodyFont: "var(--font-sans)",
    headingWeight: 650,
    bodyWeight: 400,
    lineHeight: "1.6",
    letterSpacing: "0",
  },
  shape: { radiusSm: "0.375rem", radiusMd: "0.75rem", radiusLg: "1.25rem", radiusXl: "1.75rem" },
  spacing: { page: "1rem", section: "2.5rem", card: "0.875rem", gap: "0.875rem" },
  effects: { shadow: "0 1px 2px rgb(0 0 0 / 0.06)", shadowHover: "0 18px 42px rgb(0 0 0 / 0.12)", overlay: "rgb(0 0 0 / 0.42)" },
} as const;

const definitions: readonly ThemeDefinition[] = [
  {
    key: "essential", family: "small-menu", tier: "free", name: { ar: "أساسي", en: "Essential" },
    description: { ar: "ضيافة يومية هادئة، واضحة وسريعة على الهاتف.", en: "Quiet everyday hospitality, clear and fast on every phone." },
    promise: { ar: "منيو احترافي يضع ما يهم الضيف أولاً.", en: "A professional menu that puts what guests need first." },
    tags: [{ ar: "مجاني", en: "Free" }, { ar: "واضح", en: "Clear" }, { ar: "سريع", en: "Fast" }], tokens: baseTokens,
    layout: { header: "standard", productGrid: "list", productCard: "horizontal", categoryNav: "sticky", imageRatio: "square" },
    capabilities: { dark: false, imageFirst: false, compact: false, immersive: false, featuredComposition: false, decorativeSurfaces: false, motion: false }, motion: "quiet", preview: { className: "preview-essential", image: "https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=1400&q=88" },
  },
  {
    key: "editorial", family: "contemporary-restaurant", tier: "free", name: { ar: "لَمّة", en: "Gather" },
    description: { ar: "واجهة ضيافة رقمية عربية أولاً، واضحة، هادئة، ومصممة حول الطعام والطلب.", en: "An Arabic-first hospitality interface designed around food discovery and confident ordering." },
    promise: { ar: "هوية المطعم → الاختيار المميز → الفئات → تدفق الأصناف → التفاصيل → الطلب.", en: "Identity → signature selection → cuisine rail → menu stream → detail → order." },
    tags: [{ ar: "مجاني", en: "Free" }, { ar: "عربي أولاً", en: "Arabic-first" }, { ar: "تجربة ضيافة", en: "Hospitality" }],
    tokens: { ...baseTokens, colors: { ...baseTokens.colors, background: "#f7f5f0", surface: "#ffffff", surfaceMuted: "#f0f1f3", border: "#e5e7ea", primary: "#101827", accent: "#315bff", muted: "#667085" }, typography: { ...baseTokens.typography, headingWeight: 700, lineHeight: "1.7", letterSpacing: "0" }, shape: { ...baseTokens.shape, radiusLg: "1rem", radiusXl: "1.4rem" }, spacing: { page: "1rem", section: "3rem", card: "1rem", gap: "1rem" }, effects: { shadow: "0 8px 28px rgb(16 24 39 / .08)", shadowHover: "0 18px 42px rgb(16 24 39 / .14)", overlay: "rgb(16 24 39 / .46)" } },
    layout: { header: "hero", productGrid: "list", productCard: "editorial", categoryNav: "sticky", imageRatio: "landscape" },
    capabilities: { dark: false, imageFirst: true, compact: false, immersive: false, featuredComposition: true, decorativeSurfaces: false, motion: true }, motion: "quiet", preview: { className: "preview-signal-table", image: "https://images.unsplash.com/photo-1515003197210-e0cd71810b5f?auto=format&fit=crop&w=1400&q=88" },
  },
  {
    key: "noir", family: "fine-dining-hospitality", tier: "free", name: { ar: "نوار", en: "Noir" },
    description: { ar: "مزاج ليلي سينمائي مستوحى من قوائم المطاعم الراقية والضوء الدافئ.", en: "A cinematic night-time experience inspired by fine dining and candlelight." },
    promise: { ar: "اجعل فتح المنيو لحظة دخول إلى المطعم.", en: "Make opening the menu feel like entering the restaurant." },
    tags: [{ ar: "مجاني", en: "Free" }, { ar: "سينمائي", en: "Cinematic" }, { ar: "ليلي", en: "Night" }],
    tokens: { ...baseTokens, colors: { background: "#0d0b0a", foreground: "#f6efe6", surface: "#171311", surfaceMuted: "#211a16", border: "#3a2e27", primary: "#f6efe6", primaryForeground: "#0d0b0a", accent: "#d29a5f", accentForeground: "#17110d", muted: "#aa9b90", mutedForeground: "#aa9b90" }, typography: { ...baseTokens.typography, headingWeight: 600, lineHeight: "1.58", letterSpacing: "-0.008em" }, shape: { radiusSm: "0.25rem", radiusMd: "0.5rem", radiusLg: "0.75rem", radiusXl: "1rem" }, spacing: { page: "1rem", section: "3.25rem", card: "1rem", gap: "1rem" }, effects: { shadow: "0 12px 36px rgb(0 0 0 / .28)", shadowHover: "0 28px 70px rgb(0 0 0 / .42)", overlay: "rgb(0 0 0 / .62)" } },
    layout: { header: "immersive", productGrid: "list", productCard: "editorial", categoryNav: "sticky", imageRatio: "portrait" }, capabilities: { dark: true, imageFirst: true, compact: false, immersive: true, featuredComposition: true, decorativeSurfaces: true, motion: true }, motion: "cinematic", preview: { className: "preview-noir", image: "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1400&q=88" },
  },
  {
    key: "heritage", family: "contemporary-restaurant", tier: "free", name: { ar: "مذاق", en: "Taste" },
    description: { ar: "هوية مطعم عربية معاصرة مستوحاة من تصميم مذاق: أخضر زيتوني، كريمي وذهبي بهدوء فاخر.", en: "A contemporary Arabic restaurant identity inspired by Taste: olive green, cream and restrained gold." },
    promise: { ar: "منيو فاخر يشبه موقع المطعم الحقيقي، لا قالباً جاهزاً.", en: "A refined restaurant menu that feels like the real brand, not a template." },
    tags: [{ ar: "مجاني", en: "Free" }, { ar: "مذاق", en: "Taste" }, { ar: "هوية عربية", en: "Arabic identity" }],
    tokens: { ...baseTokens, colors: { background: "#f6f0e5", foreground: "#344331", surface: "#fffdf8", surfaceMuted: "#ede3d1", border: "#e6dac7", primary: "#344331", primaryForeground: "#ffffff", accent: "#b78a42", accentForeground: "#ffffff", muted: "#756f63", mutedForeground: "#756f63" }, typography: { ...baseTokens.typography, headingWeight: 700, lineHeight: "1.6", letterSpacing: "-0.006em" }, shape: { ...baseTokens.shape, radiusSm: "0.375rem", radiusMd: "0.75rem", radiusLg: "1rem", radiusXl: "1.5rem" }, spacing: { page: "1rem", section: "3rem", card: "0.95rem", gap: "0.9rem" }, effects: { shadow: "0 8px 24px rgb(52 67 49 / .07)", shadowHover: "0 18px 40px rgb(52 67 49 / .13)", overlay: "rgb(18 26 16 / .48)" } },
    layout: { header: "hero", productGrid: "list", productCard: "editorial", categoryNav: "sticky", imageRatio: "landscape" }, capabilities: { dark: false, imageFirst: true, compact: false, immersive: false, featuredComposition: true, decorativeSurfaces: true, motion: true }, motion: "heritage", preview: { className: "preview-heritage", image: "https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=1400&q=88" },
  },
  {
    key: "gallery", family: "bakery-dessert", tier: "free", name: { ar: "غاليري", en: "Gallery" },
    description: { ar: "بطاقات ملونة جريئة بألوان ليمونية وطماطمية وحدود حبرية — الصور والمنتجات هي أبطال الصفحة.", en: "Bold coloured cards in lime and tomato with ink borders — dishes are the visual heroes." },
    promise: { ar: "اعرض أطباقك كمعرض ملون لافت، مناسب للمقاهي الشبابية.", en: "Present your dishes as a striking coloured gallery, suited to youthful cafes." },
    tags: [{ ar: "مجاني", en: "Free" }, { ar: "صور أولاً", en: "Image-first" }, { ar: "كتالوج", en: "Catalogue" }],
    tokens: { ...baseTokens, colors: { ...baseTokens.colors, background: "#f7f0e4", surface: "#fffaf2", surfaceMuted: "#d5f05c", border: "rgba(23,20,15,.16)", accent: "#ef5b3d" }, typography: { ...baseTokens.typography, headingWeight: 650, lineHeight: "1.58", letterSpacing: "-0.01em" }, shape: { ...baseTokens.shape, radiusLg: "1.25rem", radiusXl: "1.75rem" }, spacing: { page: "1rem", section: "3rem", card: "0", gap: "1rem" }, effects: { shadow: "0 2px 5px rgb(33 28 23 / .08)", shadowHover: "0 22px 55px rgb(33 28 23 / .17)", overlay: "rgb(20 15 12 / .36)" } },
    layout: { header: "standard", productGrid: "gallery-grid", productCard: "vertical", categoryNav: "scroll", imageRatio: "portrait" }, capabilities: { dark: false, imageFirst: true, compact: false, immersive: false, featuredComposition: true, decorativeSurfaces: true, motion: true }, motion: "gallery", preview: { className: "preview-gallery", image: "https://images.unsplash.com/photo-1555507036-ab1f4038808a?auto=format&fit=crop&w=1400&q=88" },
  },
] as const satisfies readonly ThemeDefinition[];

export const MENU_THEMES = definitions;
export const DEFAULT_THEME_KEY: ThemeKey = "essential";
const THEME_MAP = new Map<ThemeKey, ThemeDefinition>(definitions.map((theme) => [theme.key, theme]));
const LEGACY_THEME_ALIASES: Record<string, ThemeKey> = { minimal: "essential", coffee: "gallery", "fast-casual": "essential", "dark-dining": "noir", immersive: "noir" };
export function normalizeThemeKey(value: unknown): ThemeKey | null { if (typeof value !== "string") return null; if (THEME_MAP.has(value as ThemeKey)) return value as ThemeKey; return LEGACY_THEME_ALIASES[value] ?? null; }
export function isThemeKey(value: unknown): value is ThemeKey { return normalizeThemeKey(value) !== null; }
export function getTheme(key: ThemeKey): ThemeDefinition { return THEME_MAP.get(key) ?? THEME_MAP.get(DEFAULT_THEME_KEY)!; }
export function getThemeFamily(key: ThemeKey): TemplateFamily { return getTheme(key).family; }
export function isPremiumTheme(_key: ThemeKey): boolean { return false; }
export function canUseTheme(_key: ThemeKey, _planCode: string | null | undefined): boolean { return true; }
