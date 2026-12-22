import assert from "node:assert/strict";
import test from "node:test";
import {
  contrastRatio,
  parseHexColor,
  readableAccentOnDark,
  readableAccentOnLight,
  tenantAccentStyle,
} from "./accent-contrast.ts";

test("readable tenant accents are returned unchanged", () => {
  assert.equal(readableAccentOnLight("#8f4e32"), "#8f4e32");
  assert.equal(readableAccentOnDark("#d9bb7d"), "#d9bb7d");
});

test("pale tenant accents are darkened until prices and white button text pass AA", () => {
  for (const pale of ["#f5e663", "#d5f05c", "#ffffff", "#f6bc45", "#ef5b3d"]) {
    const guarded = readableAccentOnLight(pale);
    assert.ok(contrastRatio(guarded, "#fffaf4") >= 4.5, `${pale} -> ${guarded} on light`);
    assert.ok(contrastRatio("#ffffff", guarded) >= 4.5, `${pale} -> ${guarded} behind white`);
  }
});

test("dark tenant accents are lightened until they pass AA on dark surfaces", () => {
  for (const dark of ["#101827", "#000000", "#344331"]) {
    const guarded = readableAccentOnDark(dark);
    assert.ok(contrastRatio(guarded, "#171311") >= 4.5, `${dark} -> ${guarded} on dark`);
  }
});

test("invalid accents fall back to a readable default", () => {
  assert.equal(parseHexColor("not-a-color"), null);
  const style = tenantAccentStyle("");
  assert.ok(contrastRatio(style["--menu-accent"], "#fffaf4") >= 4.5);
  assert.ok(contrastRatio(style["--menu-accent-on-dark"], "#171311") >= 4.5);
});
