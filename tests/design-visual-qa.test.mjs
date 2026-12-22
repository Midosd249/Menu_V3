import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// Visual QA 2026-12-22: Gallery featured cards had no card CSS, so the
// title and price rendered inline and cramped at the card edge.
const gallery = readFileSync(
  new URL("../src/components/templates/bakery-dessert.tsx", import.meta.url),
  "utf8",
);

test("gallery featured card copy is a padded grid, not inline spans", () => {
  assert.match(gallery, /\.menu-featured-card-copy\s*\{[^}]*display:\s*grid/);
  assert.match(gallery, /\.menu-featured-card-copy\s*\{[^}]*padding:/);
  assert.match(gallery, /\.menu-featured-card-title\s*\{[^}]*display:\s*block/);
  assert.match(gallery, /\.menu-featured-card-price\s*\{[^}]*display:\s*block/);
});

test("gallery header image overlay stays faint enough for text contrast", () => {
  const match = gallery.match(
    /header > div:first-child\s*\{[^}]*opacity:\s*\.(\d+)/,
  );
  assert.ok(match, "header overlay opacity rule exists");
  assert.ok(Number(`0.${match[1]}`) <= 0.1, "overlay opacity <= 0.10");
});
