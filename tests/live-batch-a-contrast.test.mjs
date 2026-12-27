import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(path, "utf8");
const platformTheme = read("src/platform-theme.css");
const w8 = read("src/w8-internal-visual-scope-fix.css");
const colors = read("src/colors.css");
const styles = read("src/styles.css");

test("every menu root and thumbnail carries the data-menu-surface marker", () => {
  for (const path of [
    "src/components/public-menu.tsx",
    "src/components/templates/taste.tsx",
    "src/components/templates/signal-table.tsx",
    "src/components/templates/fine-dining-hospitality.tsx",
    "src/components/templates/bakery-dessert.tsx",
    "src/components/theme-thumbnail.tsx",
  ]) {
    assert.match(read(path), /data-menu-surface/, path);
  }
});

test("dark platform chrome never matches a menu surface or its descendants", () => {
  assert.match(platformTheme, /:not\(\[data-menu-surface\] \*\)/);
  assert.match(platformTheme, /header:not\(\[data-menu-surface\] \*\)/);
  assert.match(platformTheme, /:where\(input, textarea, select\):not\(\[data-menu-surface\] \*\)/);
  assert.doesNotMatch(platformTheme, /header:not\(:has\(\.menu-public-shell\)\)/);
});

test("orange CTA keeps dark ink on ember in dark chrome", () => {
  assert.match(platformTheme, /a\.bg-ink\.text-paper[\s\S]*?color: #0F1115 !important/);
});

test("nav aside styling is scoped to the navigation aside only", () => {
  for (const css of [platformTheme, w8, colors]) {
    assert.match(css, /aside\[data-studio-nav\]/);
    assert.doesNotMatch(css, /\) aside \{/);
    assert.doesNotMatch(css, /\) aside :where/);
  }
  assert.match(read("src/components/studio-shell.tsx"), /<aside data-studio-nav/);
});

test("success/danger tokens are defined in every scope that uses them", () => {
  assert.match(styles, /--color-success:/);
  assert.match(styles, /--color-danger:/);
  assert.match(platformTheme, /--color-success: #1FD1A5/);
  assert.match(platformTheme, /--color-danger: #FF8B82/);
  assert.match(w8, /--color-success:/);
  assert.match(colors, /--color-success: var\(--internal-success\)/);
});

test("noir remaps legacy Tailwind vars so dialogs/cart/links stay noir", () => {
  const noir = colors.slice(colors.indexOf('html[data-menu-theme="noir"]'));
  assert.match(noir, /--color-paper: var\(--noir-surface\)/);
  assert.match(noir, /--color-ink-soft: var\(--noir-soft\)/);
  assert.match(noir, /--color-accent: var\(--noir-bronze-soft\)/);
});

test("root declares light+dark color-scheme support", () => {
  assert.match(read("src/routes/__root.tsx"), /\{ name: "color-scheme", content: "light dark" \}/);
});

test("orders page offers only lawful transitions and hides cancel for terminal orders", () => {
  const orders = read("src/routes/studio/orders.tsx");
  assert.doesNotMatch(orders, /secondaryStatuses/);
  assert.match(orders, /order\.status\s*!==\s*"cancelled"\s*&&\s*order\.status\s*!==\s*"completed"/);
});
