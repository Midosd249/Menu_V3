import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DB = readFileSync(join(ROOT, "src/lib/db.ts"), "utf8");

test("PGlite mirrors the production menu_v3 schema instead of skipping migrations", () => {
  assert.doesNotMatch(DB, /isPgliteIncompatibleMigration/);
  assert.match(DB, /PGLITE_BOOTSTRAP_SQL/);
  assert.match(DB, /applyPgliteMigrations\(pg, pending\)/);
  assert.match(DB, /insert into public\._migrations|from public\._migrations/);
});
