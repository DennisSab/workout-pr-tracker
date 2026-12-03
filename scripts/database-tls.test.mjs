import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { rootCertificates } from "node:tls";
import test from "node:test";
import {
  verifiedPostgresConfig,
  verifiedPrismaConnectionString,
} from "../lib/postgres-tls.mjs";

const connectionString =
  "postgresql://postgres.project:password@pooler.example:6543/postgres?pgbouncer=true";
const ca = rootCertificates[0];

test("node-postgres configuration always verifies a valid CA", () => {
  const config = verifiedPostgresConfig(connectionString, {
    env: { SUPABASE_DB_CA_CERT: ca },
  });

  assert.equal(config.connectionString, connectionString);
  assert.equal(config.ssl.rejectUnauthorized, true);
  assert.equal(config.ssl.ca, ca);
});

test("TLS configuration fails closed without a valid CA", () => {
  assert.throws(
    () => verifiedPostgresConfig(connectionString, { env: {} }),
    /CA certificate is required/
  );
  assert.throws(
    () =>
      verifiedPostgresConfig(connectionString, {
        env: { SUPABASE_DB_CA_CERT: "not a certificate" },
      }),
    /not valid PEM/
  );
});

test("connection-string TLS options cannot override verified configuration", () => {
  const options = [
    "sslmode=require",
    "sslmode=" + "no-verify",
    "sslrootcert=other.crt",
  ];
  for (const option of options) {
    assert.throws(
      () =>
        verifiedPostgresConfig(`${connectionString}&${option}`, {
          env: { SUPABASE_DB_CA_CERT: ca },
        }),
      /TLS is configured separately/
    );
  }
});

test("Prisma CLI always uses full verification", () => {
  const url = new URL(
    verifiedPrismaConnectionString(connectionString, { env: {} })
  );

  assert.equal(url.searchParams.get("sslmode"), "verify-full");
  assert.equal(url.searchParams.has("sslrootcert"), false);
});

test("database connection code never disables certificate verification", async () => {
  const files = [
    "../lib/postgres-tls.mjs",
    "../lib/prisma.ts",
    "./identify-database.mjs",
    "./sync-exercise-catalog.mjs",
    "./preview-historical-workouts.mjs",
    "./import-historical-workouts.mjs",
  ];
  const sources = await Promise.all(
    files.map((file) => readFile(new URL(file, import.meta.url), "utf8"))
  );
  const insecureRejectOption = "rejectUnauthorized" + ": false";
  const insecureSslMode = "sslmode=" + "no-verify";

  for (const source of sources) {
    assert.equal(source.includes(insecureRejectOption), false);
    assert.equal(source.includes(insecureSslMode), false);
  }
});

// #25: an empty or whitespace-only variable must count as "not set" everywhere.
test("an empty SUPABASE_DB_CA_CERT falls back to SUPABASE_DB_CA_CERT_PATH", async () => {
  const { mkdtemp, writeFile } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const dir = await mkdtemp(join(tmpdir(), "workoutpr-ca-"));
  const path = join(dir, "ca.crt");
  await writeFile(path, ca);

  for (const empty of ["", "   ", "\n"]) {
    const config = verifiedPostgresConfig(connectionString, {
      env: { SUPABASE_DB_CA_CERT: empty, SUPABASE_DB_CA_CERT_PATH: path },
    });
    assert.equal(config.ssl.ca, ca);
  }
  // And the reverse: an empty path doesn't block an inline certificate.
  const inline = verifiedPostgresConfig(connectionString, {
    env: { SUPABASE_DB_CA_CERT: ca, SUPABASE_DB_CA_CERT_PATH: "  " },
  });
  assert.equal(inline.ssl.ca, ca);
});

test("both CA variables empty still fails closed", () => {
  assert.throws(
    () =>
      verifiedPostgresConfig(connectionString, {
        env: { SUPABASE_DB_CA_CERT: " ", SUPABASE_DB_CA_CERT_PATH: "" },
      }),
    /CA certificate is required/
  );
});
