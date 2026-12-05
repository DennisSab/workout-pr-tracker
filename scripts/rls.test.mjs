import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import test from "node:test";

// #51: Supabase's Data API roles must never reach the app's tables.
const dir = new URL("../prisma/migrations/", import.meta.url);
const RLS_MIGRATION = "20261205090000_enable_rls";

test("the RLS migration enables RLS and revokes API-role access on every public table", async () => {
  const sql = (await readFile(new URL(`${RLS_MIGRATION}/migration.sql`, dir), "utf8")).replace(/--.*$/gm, "");
  assert.match(sql, /FROM pg_tables WHERE schemaname = 'public'/);
  assert.match(sql, /ENABLE ROW LEVEL SECURITY/);
  assert.match(sql, /REVOKE ALL ON TABLE public\.%I FROM anon, authenticated/);
  assert.match(sql, /ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public\s+REVOKE ALL ON TABLES FROM anon, authenticated/);
  assert.doesNotMatch(sql, /\b(DROP|DELETE|TRUNCATE|DISABLE ROW LEVEL SECURITY)\b/i);
});

test("every table created after it also enables RLS", async () => {
  const later = (await readdir(dir, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory() && entry.name > RLS_MIGRATION)
    .map((entry) => entry.name);
  for (const name of later) {
    const sql = (await readFile(new URL(`${name}/migration.sql`, dir), "utf8")).replace(/--.*$/gm, "");
    for (const [, table] of sql.matchAll(/CREATE TABLE\s+(?:IF NOT EXISTS\s+)?(?:"public"\.)?"([^"]+)"/gi)) {
      assert.match(
        sql,
        new RegExp(`ALTER TABLE\\s+(?:"public"\\.)?"${table}"\\s+ENABLE ROW LEVEL SECURITY`),
        `${name} creates "${table}" without enabling RLS`
      );
    }
  }
});
