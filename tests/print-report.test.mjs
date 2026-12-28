import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(path, "utf8");
const component = read("src/components/menu-report.tsx");
const route = read("src/routes/studio/reports.tsx");
const css = read("src/report-print.css");
const bundle = read("src/css-bundles/root-platform.css");

test("report never uses the flipping ink/paper utilities that caused cream-on-cream", () => {
  assert.doesNotMatch(component, /\b(bg-ink|text-paper|bg-paper|text-ink)\b/);
  assert.doesNotMatch(route, /\b(bg-ink|text-paper)\b/);
  assert.match(component, /menuun-report rpt-root/);
});

test("report owns explicit light, dark and print palettes", () => {
  assert.match(css, /\.menuun-report \{[\s\S]*?--rpt-ink: #1d1710/);
  assert.match(css, /html\[data-platform-theme="dark"\] \.menuun-report \{[\s\S]*?--rpt-ink: #fff7ed/);
  assert.match(css, /@media print \{[\s\S]*?--rpt-ink: #14100b/);
  // Dark text re-assertion out-specifies the platform chrome forced color.
  assert.match(css, /\[data-platform-chrome\] \.menuun-report\.rpt-root :where\(/);
  assert.match(bundle, /@import "\.\.\/report-print\.css";/);
});

test("report carries Menuun identity, period, KPIs, tables and recommendations", () => {
  assert.match(component, /MenuunLogo/);
  assert.match(component, /rpt-logo-plate/);
  assert.match(component, /periodStart/);
  assert.match(component, /topProducts/);
  assert.match(component, /byCategory/);
  assert.match(component, /series\.map/);
  assert.match(component, /advisor\.actions/);
  assert.match(component, /advisor\.insights/);
  assert.match(component, /<table className="rpt-table">/);
});

test("print output hides studio chrome and paginates cleanly", () => {
  assert.match(css, /@page \{[\s\S]*?size: A4/);
  assert.match(css, /counter\(page\)/);
  assert.match(css, /counter\(pages\)/);
  assert.match(css, /body:has\(\.menuun-report\) aside:not\(\.menuun-report \*\)/);
  assert.match(css, /body:has\(\.menuun-report\) nav:not\(\.menuun-report \*\)/);
  assert.match(css, /\.rpt-no-print \{\s*display: none !important;/);
  assert.match(css, /break-inside: avoid/);
  assert.match(css, /display: table-header-group/);
  assert.match(route, /rpt-no-print/);
});
