import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// Visual QA 2026-12-22: Gallery featured cards had no card CSS, so the
// title and price rendered inline and cramped at the card edge.
const gallery = readFileSync(
  new URL("../src/components/templates/bakery-dessert.tsx", import.meta.url),
  "utf8",
);
// Theme polish 2026-12-23: featured-card CSS moved from the inline <style>
// block into the canva-parity layer; the contract is unchanged.
const galleryCss = readFileSync(
  new URL("../src/theme-gallery-canva-parity.css", import.meta.url),
  "utf8",
);

test("gallery featured card copy is a padded grid, not inline spans", () => {
  assert.match(galleryCss, /\.menu-featured-card-copy\{[^}]*display:grid/);
  assert.match(galleryCss, /\.menu-featured-card-copy\{[^}]*padding:/);
  assert.match(galleryCss, /\.menu-featured-card-title\{[^}]*display:block/);
  assert.match(galleryCss, /\.menu-featured-card-price\{[^}]*display:block/);
});

test("gallery header cover is visible under an ink scrim", () => {
  // Theme polish 2026-12-23 (owner-approved): the 8% ghost cover is gone;
  // the cover renders at full opacity and text contrast comes from the
  // ink gradient scrim above it.
  const match = gallery.match(
    /header > div:first-child\s*\{[^}]*opacity:\s*([\d.]+)/,
  );
  assert.ok(match, "header cover opacity rule exists");
  assert.ok(Number(match[1]) >= 0.9, "cover opacity >= 0.9");
  assert.match(gallery, /linear-gradient\(180deg, rgb\(23 20 15 \/ \.42\), rgb\(23 20 15 \/ \.72\)\)/);
});
