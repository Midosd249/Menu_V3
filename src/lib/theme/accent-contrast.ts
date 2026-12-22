/**
 * Tenant accent contrast guard (Design Batch A).
 *
 * Tenants pick a free accent color that colors prices and quick-add buttons
 * on the public menu. An unreadable pick (e.g. pale yellow) must not make
 * prices or button labels unreadable, so the color actually rendered is
 * adjusted toward black/white until it meets WCAG AA (4.5:1) for normal
 * text on the surfaces it is used on. The stored tenant value is untouched.
 */

const LIGHT_SURFACE = "#fffaf4";
const DARK_SURFACE = "#171311";
const WHITE = "#ffffff";
const FALLBACK_ACCENT = "#8f4e32";
const MIN_CONTRAST = 4.5;

type Rgb = { r: number; g: number; b: number };

export function parseHexColor(value: string | null | undefined): Rgb | null {
  if (!value) return null;
  const hex = value.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{3}$/.test(hex)) {
    const [r, g, b] = [...hex].map((channel) => Number.parseInt(channel + channel, 16));
    return { r, g, b };
  }
  if (/^[0-9a-fA-F]{6}$/.test(hex)) {
    return {
      r: Number.parseInt(hex.slice(0, 2), 16),
      g: Number.parseInt(hex.slice(2, 4), 16),
      b: Number.parseInt(hex.slice(4, 6), 16),
    };
  }
  return null;
}

function toHex({ r, g, b }: Rgb): string {
  const channel = (value: number) =>
    Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, "0");
  return `#${channel(r)}${channel(g)}${channel(b)}`;
}

function luminance({ r, g, b }: Rgb): number {
  const linearize = (value: number) => {
    const channel = value / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
}

export function contrastRatio(foreground: string, background: string): number {
  const fg = parseHexColor(foreground);
  const bg = parseHexColor(background);
  if (!fg || !bg) return 1;
  const [lighter, darker] = [luminance(fg), luminance(bg)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

function mix(color: Rgb, target: Rgb, amount: number): Rgb {
  return {
    r: color.r + (target.r - color.r) * amount,
    g: color.g + (target.g - color.g) * amount,
    b: color.b + (target.b - color.b) * amount,
  };
}

/**
 * Accent safe as text on light surfaces and as a button background behind
 * white text. Already-readable colors are returned unchanged (normalized).
 */
export function readableAccentOnLight(value: string | null | undefined): string {
  const parsed = parseHexColor(value) ?? parseHexColor(FALLBACK_ACCENT)!;
  let current = parsed;
  for (let step = 0; step < 40; step += 1) {
    const hex = toHex(current);
    if (contrastRatio(hex, LIGHT_SURFACE) >= MIN_CONTRAST && contrastRatio(WHITE, hex) >= MIN_CONTRAST) {
      return hex;
    }
    current = mix(current, { r: 0, g: 0, b: 0 }, 0.08);
  }
  return toHex(current);
}

/** Accent safe as text on dark surfaces (e.g. Noir prices). */
export function readableAccentOnDark(value: string | null | undefined): string {
  const parsed = parseHexColor(value) ?? parseHexColor(FALLBACK_ACCENT)!;
  let current = parsed;
  for (let step = 0; step < 40; step += 1) {
    const hex = toHex(current);
    if (contrastRatio(hex, DARK_SURFACE) >= MIN_CONTRAST) return hex;
    current = mix(current, { r: 255, g: 255, b: 255 }, 0.08);
  }
  return toHex(current);
}

/** CSS custom properties for the public-menu shell. */
export function tenantAccentStyle(accentColor: string | null | undefined): Record<string, string> {
  return {
    "--menu-accent": readableAccentOnLight(accentColor),
    "--menu-accent-on-dark": readableAccentOnDark(accentColor),
  };
}
