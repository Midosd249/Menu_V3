import { useState } from "react";
import type { ThemeDefinition } from "@/lib/theme";
import type { Category, Product, Tenant } from "@/lib/menu/types";

/**
 * Real-data miniature of the tenant's own menu in a theme's visual system:
 * cover/logo, restaurant name, category chips and the first available
 * products with prices — instead of an abstract gradient. Theme identity
 * comes from the registry tokens/layout, so the five previews stay
 * recognisably Essential / Gather / Noir / Taste / Gallery.
 */
export function ThemeThumbnail({
  theme,
  tenant,
  categories,
  products,
  lang,
}: {
  theme: ThemeDefinition;
  tenant: Tenant;
  categories: Category[];
  products: Product[];
  lang: "ar" | "en";
}) {
  const colors = theme.tokens.colors;
  // Miniature text is tiny; raw accent/muted tokens fall under 4.5:1 on the
  // light themes, so text (not fills) mixes toward the theme foreground.
  const accentText = `color-mix(in oklab, ${colors.accent} 62%, ${colors.foreground})`;
  const mutedText = `color-mix(in oklab, ${colors.muted} 78%, ${colors.foreground})`;
  const name = lang === "ar" ? tenant.nameAr : tenant.nameEn || tenant.nameAr;
  const chips = categories.filter((category) => category.isActive).slice(0, 3);
  const items = [...products]
    .sort((a, b) => Number(b.isAvailable) - Number(a.isAvailable) || a.sortOrder - b.sortOrder)
    .slice(0, theme.key === "gallery" || theme.layout.header !== "standard" ? 2 : 3);
  const cover = tenant.coverUrl || items.find((item) => item.imageUrl)?.imageUrl || "";
  const hero = theme.layout.header === "hero" || theme.layout.header === "immersive";
  const price = (value: number) =>
    `${value.toLocaleString(lang === "ar" ? "ar-SA" : "en-US", { maximumFractionDigits: 2 })} ${lang === "ar" ? "ر.س" : tenant.currency || "SAR"}`;

  return (
    <div
      data-menu-surface
      data-theme-thumbnail={theme.key}
      aria-hidden="true"
      className="relative flex h-[220px] flex-col overflow-hidden text-start"
      style={{ background: colors.background, color: colors.foreground }}
    >
      {hero ? (
        <div className="relative h-[68px] shrink-0 overflow-hidden" style={{ background: colors.surfaceMuted }}>
          {cover ? (
            <ThumbImage src={cover} fallbackLabel={name} className="absolute inset-0 h-full w-full object-cover" />
          ) : (
            <span aria-hidden="true" className="absolute -top-3 end-3 font-display text-[64px] font-bold leading-none opacity-15">
              {name.trim().charAt(0) || "M"}
            </span>
          )}
          <div
            className="absolute inset-0"
            style={{ background: `linear-gradient(to top, ${colors.background} 4%, transparent 72%)` }}
          />
          <div className="absolute inset-x-3 bottom-1.5 flex items-end gap-2">
            {tenant.logoUrl ? (
              <ThumbImage
                src={tenant.logoUrl}
                fallbackLabel={name}
                className="size-8 shrink-0 rounded-lg object-cover ring-1 ring-black/10"
              />
            ) : null}
            <strong className="truncate font-display text-[17px] leading-tight">{name}</strong>
          </div>
        </div>
      ) : (
        <div className="flex shrink-0 items-center gap-2 px-3 pt-3">
          {tenant.logoUrl ? (
            <ThumbImage
              src={tenant.logoUrl}
              fallbackLabel={name}
              className="size-8 shrink-0 rounded-lg object-cover ring-1 ring-black/10"
            />
          ) : (
            <span
              className="grid size-8 shrink-0 place-items-center rounded-lg font-display text-sm font-bold"
              style={{ background: colors.primary, color: colors.primaryForeground }}
            >
              {name.trim().charAt(0) || "M"}
            </span>
          )}
          <span className="min-w-0">
            <strong className="block truncate font-display text-[16px] leading-tight">{name}</strong>
            {tenant.city ? (
              <span className="block truncate text-[10px]" style={{ color: mutedText }}>
                {tenant.city}
              </span>
            ) : null}
          </span>
        </div>
      )}

      {chips.length ? (
        <div className="flex shrink-0 gap-1.5 overflow-hidden px-3 pt-2">
          {chips.map((chip, index) => (
            <span
              key={chip.id}
              className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium"
              style={
                index === 0
                  ? { background: colors.primary, color: colors.primaryForeground }
                  : { background: colors.surfaceMuted, color: mutedText }
              }
            >
              {lang === "ar" ? chip.nameAr : chip.nameEn || chip.nameAr}
            </span>
          ))}
        </div>
      ) : null}

      {theme.key === "gallery" ? (
        <div className="grid flex-1 grid-cols-2 gap-2 px-3 py-2.5">
          {items.map((item) => (
            <div
              key={item.id}
              className="overflow-hidden border-2"
              style={{
                background: colors.surface,
                borderColor: colors.foreground,
                borderRadius: theme.tokens.shape.radiusLg,
              }}
            >
              <div className="h-[52px]" style={{ background: colors.surfaceMuted }}>
                {item.imageUrl ? (
                  <ThumbImage src={item.imageUrl} fallbackLabel={item.nameAr} className="h-full w-full object-cover" />
                ) : null}
              </div>
              <div className="px-2 py-1.5">
                <p className="truncate text-[11px] font-semibold">
                  {lang === "ar" ? item.nameAr : item.nameEn || item.nameAr}
                </p>
                <p dir="auto" className="whitespace-nowrap text-[11px] font-bold" style={{ color: accentText }}>
                  {price(item.price)}
                </p>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid min-w-0 flex-1 content-start gap-1.5 px-3 py-2.5">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex min-w-0 items-center gap-2 overflow-hidden px-2 py-1"
              style={{
                background: colors.surface,
                border: `1px solid ${colors.border}`,
                borderRadius: theme.tokens.shape.radiusMd,
              }}
            >
              <span
                className="grid size-7 shrink-0 place-items-center overflow-hidden font-display text-xs font-bold"
                style={{
                  background: colors.surfaceMuted,
                  color: accentText,
                  borderRadius: theme.tokens.shape.radiusSm,
                }}
              >
                {item.imageUrl ? (
                  <ThumbImage src={item.imageUrl} fallbackLabel={item.nameAr} className="h-full w-full object-cover" />
                ) : (
                  (lang === "ar" ? item.nameAr : item.nameEn || item.nameAr).trim().charAt(0)
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[11.5px] font-semibold leading-tight">
                  {lang === "ar" ? item.nameAr : item.nameEn || item.nameAr}
                </span>
                {item.descriptionAr || item.descriptionEn ? (
                  <span className="block truncate text-[10px] leading-tight" style={{ color: mutedText }}>
                    {lang === "ar" ? item.descriptionAr : item.descriptionEn || item.descriptionAr}
                  </span>
                ) : null}
              </span>
              <span dir="auto" className="shrink-0 whitespace-nowrap text-[11.5px] font-bold" style={{ color: accentText }}>
                {price(item.price)}
              </span>
            </div>
          ))}
          {!items.length ? (
            <p className="px-1 py-3 text-[11px]" style={{ color: mutedText }}>
              {lang === "ar" ? "أضف أول صنف لترى معاينة منيوك هنا." : "Add your first item to preview your menu here."}
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}

function ThumbImage({
  src,
  fallbackLabel,
  className,
}: {
  src: string;
  fallbackLabel: string;
  className: string;
}) {
  const [broken, setBroken] = useState(false);
  if (broken) {
    return (
      <span className={`grid place-items-center bg-black/5 font-display text-sm font-bold ${className}`}>
        {fallbackLabel.trim().charAt(0) || "M"}
      </span>
    );
  }
  return <img src={src} alt="" loading="lazy" decoding="async" onError={() => setBroken(true)} className={className} />;
}
