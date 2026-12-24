import type { ThemeKey } from "@/lib/theme";

/**
 * One bundled stylesheet per theme. Each bundle @imports the shared public
 * layers followed by that theme's layers in the exact previous link order,
 * so the cascade is unchanged while a menu page loads a single theme
 * stylesheet instead of 5-11 render-blocking requests.
 */
import essentialThemeBundleCss from "../../css-bundles/theme-essential.css?url";
import editorialThemeBundleCss from "../../css-bundles/theme-editorial.css?url";
import noirThemeBundleCss from "../../css-bundles/theme-noir.css?url";
import heritageThemeBundleCss from "../../css-bundles/theme-heritage.css?url";
import galleryThemeBundleCss from "../../css-bundles/theme-gallery.css?url";

const THEME_STYLESHEETS: Record<ThemeKey, readonly string[]> = {
  essential: [essentialThemeBundleCss],
  editorial: [editorialThemeBundleCss],
  noir: [noirThemeBundleCss],
  heritage: [heritageThemeBundleCss],
  gallery: [galleryThemeBundleCss],
};

export function getThemeStylesheets(theme: ThemeKey): readonly string[] {
  return [...new Set(THEME_STYLESHEETS[theme])];
}

function hasStylesheet(href: string): boolean {
  return Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')).some(
    (link) => link.href === new URL(href, window.location.href).href,
  );
}

export function syncThemeStylesheets(theme: ThemeKey): Promise<void> {
  if (typeof document === "undefined") return Promise.resolve();

  const desired = new Set(getThemeStylesheets(theme));
  const managedLinks = Array.from(
    document.querySelectorAll<HTMLLinkElement>('link[data-menu-runtime-theme-style]'),
  );

  for (const link of managedLinks) {
    if (!desired.has(link.dataset.menuRuntimeThemeStyle ?? "")) {
      link.remove();
    }
  }

  const pending: Promise<void>[] = [];

  for (const href of desired) {
    if (hasStylesheet(href)) continue;

    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.dataset.menuRuntimeThemeStyle = href;

    pending.push(
      new Promise<void>((resolve, reject) => {
        link.addEventListener("load", () => resolve(), { once: true });
        link.addEventListener("error", () => reject(new Error(`theme stylesheet failed: ${href}`)), { once: true });
      }),
    );

    document.head.appendChild(link);
  }

  return Promise.all(pending).then(() => undefined);
}
