import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

// #1: the catalog migration must stay additive and match the agreed exercises.
const sql = await readFile(
  new URL("../prisma/migrations/20261202090000_add_catalog_exercises/migration.sql", import.meta.url),
  "utf8"
);
const code = sql.replace(/--.*$/gm, ""); // ignore comments
const groups = new Set(["Chest", "Shoulders", "Triceps", "Back", "Biceps", "Legs"]);

const rows = [...code.matchAll(/\('([0-9a-f-]{36})',\s*'([^']+)',\s*'([^']+)'\)/g)].map(
  ([, id, name, muscleGroup]) => ({ id, name, muscleGroup })
);

test("adds exactly the four requested exercises with valid muscle groups", () => {
  assert.deepEqual(
    rows.map(({ name, muscleGroup }) => [name, muscleGroup]),
    [
      ["Plate Loaded Lat Pulldown", "Back"],
      ["Cable Bicep Curl", "Biceps"],
      ["ISO Lateral Shoulder Press", "Shoulders"],
      ["ISO Lateral Horizontal Bench Press", "Chest"],
    ]
  );
  for (const row of rows) assert.ok(groups.has(row.muscleGroup), row.name);
  assert.equal(new Set(rows.map((row) => row.id)).size, rows.length, "IDs must be unique");
});

test("is additive only and skips names that already exist", () => {
  assert.doesNotMatch(code, /\b(DELETE|UPDATE|DROP|TRUNCATE|ALTER)\b/i);
  assert.match(code, /WHERE NOT EXISTS/i);
  assert.match(code, /lower\(btrim\(existing\.name\)\)\s*=\s*lower\(btrim\(new_exercise\.name\)\)/);
  assert.match(code, /^BEGIN;/m);
  assert.match(code, /^COMMIT;/m);
});

test("new names don't collide with the original catalog", async () => {
  const canonical = JSON.parse(
    await readFile(new URL("./canonical-exercises.json", import.meta.url), "utf8")
  );
  const existing = new Set(canonical.map((row) => row.name.trim().toLowerCase()));
  for (const row of rows) assert.ok(!existing.has(row.name.toLowerCase()), row.name);
});

test("#48 adds only Pull-Up, additively", async () => {
  const source = await readFile(
    new URL("../prisma/migrations/20261204090000_add_pull_up/migration.sql", import.meta.url),
    "utf8"
  );
  const statements = source.replace(/--.*$/gm, "");
  assert.deepEqual(
    [...statements.matchAll(/\('[0-9a-f-]{36}',\s*'([^']+)',\s*'([^']+)'\)/g)].map((m) => [m[1], m[2]]),
    [["Pull-Up", "Back"]]
  );
  assert.doesNotMatch(statements, /\b(DELETE|UPDATE|DROP|TRUNCATE|ALTER)\b/i);
  assert.match(statements, /WHERE NOT EXISTS/i);
});
