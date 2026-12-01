// One-off, owner-only move of V1 workouts to the owner's Google-linked user (#19).
//
// V1 attached every workout to whichever User row findFirst() returned, so
// those workouts belong to a legacy user with no email and no Google Account.
// V2 never claims them automatically. This script moves them, explicitly:
//
//   --list                               read-only: users with masked emails and counts
//   --from <legacyId> --to <googleId>    read-only dry run: checks and counts
//   ... --apply --expect-workouts <n> --confirm-project <ref>
//                                        moves them in one transaction
//
// Target selection comes from the environment (DATABASE_ENV, SUPABASE_PROJECT_REF,
// DIRECT_URL or DATABASE_URL, CA cert), checked by inspectDatabaseTarget().
// Nothing is deleted; the legacy user row is left in place.
import { pathToFileURL } from "node:url";
import nextEnv from "@next/env";
import pg from "pg";
import { verifiedPostgresConfig } from "../lib/postgres-tls.mjs";
import { inspectDatabaseTarget } from "./database-safety.mjs";

const USAGE =
  "Usage: --list | --from <legacyUserId> --to <googleUserId> " +
  "[--apply --expect-workouts <n> --confirm-project <ref>]";

export function parseArgs(argv) {
  const options = { list: false, apply: false };
  const valueFlags = {
    "--from": "from",
    "--to": "to",
    "--expect-workouts": "expectWorkouts",
    "--confirm-project": "confirmProject",
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--list") options.list = true;
    else if (arg === "--apply") options.apply = true;
    else if (arg in valueFlags) {
      const value = argv[i + 1];
      if (!value || value.startsWith("--")) throw new Error(`${arg} needs a value. ${USAGE}`);
      options[valueFlags[arg]] = value;
      i += 1;
    } else {
      throw new Error(`Unknown argument: ${arg}. ${USAGE}`);
    }
  }

  if (options.list) {
    if (Object.keys(options).length > 2 || options.apply) {
      throw new Error(`--list takes no other arguments. ${USAGE}`);
    }
    return { mode: "list" };
  }

  if (!options.from || !options.to) throw new Error(USAGE);
  if (options.from === options.to) throw new Error("--from and --to must be different users.");

  if (!options.apply) {
    if (options.expectWorkouts || options.confirmProject) {
      throw new Error("--expect-workouts and --confirm-project are only used with --apply.");
    }
    return { mode: "dry-run", from: options.from, to: options.to };
  }

  if (!/^[1-9]\d*$/.test(options.expectWorkouts ?? "")) {
    throw new Error("--apply needs --expect-workouts <n> (the count from the dry run).");
  }
  if (!options.confirmProject) {
    throw new Error("--apply needs --confirm-project <SUPABASE_PROJECT_REF>.");
  }
  return {
    mode: "apply",
    from: options.from,
    to: options.to,
    expectWorkouts: Number(options.expectWorkouts),
    confirmProject: options.confirmProject,
  };
}

export function maskEmail(email) {
  if (!email) return null;
  const [local, domain] = email.split("@");
  if (!domain) return "***";
  return `${local.slice(0, 1)}***@${domain}`;
}

// from/to: { id, email, googleAccounts, workouts } or undefined when missing.
export function validateMove(from, to) {
  if (!from) throw new Error("Legacy user (--from) was not found.");
  if (!to) throw new Error("Target user (--to) was not found.");
  if (from.email !== null || from.googleAccounts !== 0) {
    throw new Error("--from must be a legacy V1 user: no email and no Google account.");
  }
  if (from.workouts === 0) throw new Error("Legacy user has no workouts to move.");
  if (to.googleAccounts !== 1) {
    throw new Error("--to must be a user with exactly one linked Google account.");
  }
}

const USER_SUMMARY_SQL = `
  SELECT u.id,
         u.email,
         (SELECT COUNT(*)::int FROM public."Account" a
           WHERE a."userId" = u.id AND a.provider = 'google') AS "googleAccounts",
         (SELECT COUNT(*)::int FROM public."Workout" w WHERE w."userId" = u.id) AS workouts,
         (SELECT COUNT(*)::int FROM public."WorkoutSet" s
           JOIN public."Workout" w ON w.id = s."workoutId"
          WHERE w."userId" = u.id) AS sets,
         (SELECT to_char(MIN(w.date), 'YYYY-MM-DD') FROM public."Workout" w
           WHERE w."userId" = u.id) AS "firstWorkout",
         (SELECT to_char(MAX(w.date), 'YYYY-MM-DD') FROM public."Workout" w
           WHERE w."userId" = u.id) AS "lastWorkout"
    FROM public."User" u`;

async function summarizeUsers(client, ids) {
  const { rows } = ids
    ? await client.query(`${USER_SUMMARY_SQL} WHERE u.id = ANY($1) ORDER BY u.id`, [ids])
    : await client.query(`${USER_SUMMARY_SQL} ORDER BY workouts DESC, u.id`);
  return rows;
}

function publicSummary(row) {
  return row && { ...row, email: maskEmail(row.email) };
}

// Runs inside an open transaction. Locks both users' workouts, re-checks the
// plan, moves, and verifies. Throws (so the caller rolls back) on any mismatch.
export async function moveWorkouts(client, { from, to, expectWorkouts }) {
  await client.query(
    'SELECT id FROM public."Workout" WHERE "userId" = ANY($1) FOR UPDATE',
    [[from, to]]
  );
  const rows = await summarizeUsers(client, [from, to]);
  const before = {
    from: rows.find((row) => row.id === from),
    to: rows.find((row) => row.id === to),
  };
  validateMove(before.from, before.to);
  if (before.from.workouts !== expectWorkouts) {
    throw new Error(
      `Expected ${expectWorkouts} workouts but the legacy user has ${before.from.workouts}. Run the dry run again.`
    );
  }

  const result = await client.query(
    'UPDATE public."Workout" SET "userId" = $2 WHERE "userId" = $1',
    [from, to]
  );
  if (result.rowCount !== expectWorkouts) {
    throw new Error(`Moved ${result.rowCount} workouts, expected ${expectWorkouts}.`);
  }

  const afterRows = await summarizeUsers(client, [from, to]);
  const after = {
    from: afterRows.find((row) => row.id === from),
    to: afterRows.find((row) => row.id === to),
  };
  if (
    after.from.workouts !== 0 ||
    after.to.workouts !== before.to.workouts + expectWorkouts ||
    after.to.sets !== before.to.sets + before.from.sets
  ) {
    throw new Error("Post-move counts do not add up.");
  }
  return { before, after, moved: result.rowCount };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  nextEnv.loadEnvConfig(process.cwd(), true);
  const target = inspectDatabaseTarget();
  if (args.mode === "apply" && args.confirmProject !== target.projectRef) {
    throw new Error("--confirm-project does not match SUPABASE_PROJECT_REF.");
  }

  const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
  const client = new pg.Client({
    ...verifiedPostgresConfig(connectionString, {
      variableName: process.env.DIRECT_URL ? "DIRECT_URL" : "DATABASE_URL",
    }),
    connectionTimeoutMillis: 10000,
  });

  let inTransaction = false;
  try {
    await client.connect();
    await client.query(
      args.mode === "apply" ? "BEGIN" : "BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY"
    );
    inTransaction = true;
    await client.query("SET LOCAL lock_timeout = '5s'");
    await client.query("SET LOCAL statement_timeout = '15s'");

    if (args.mode === "list") {
      const users = await summarizeUsers(client);
      await client.query("ROLLBACK");
      inTransaction = false;
      console.log(JSON.stringify({ mode: "LIST (read only)", target, users: users.map(publicSummary) }, null, 2));
      return;
    }

    if (args.mode === "dry-run") {
      const rows = await summarizeUsers(client, [args.from, args.to]);
      await client.query("ROLLBACK");
      inTransaction = false;
      const from = rows.find((row) => row.id === args.from);
      const to = rows.find((row) => row.id === args.to);
      validateMove(from, to);
      console.log(JSON.stringify({
        mode: "DRY RUN (read only, nothing changed)",
        target,
        from: publicSummary(from),
        to: publicSummary(to),
        wouldMove: { workouts: from.workouts, sets: from.sets },
        next: `--apply --expect-workouts ${from.workouts} --confirm-project ${target.projectRef}`,
      }, null, 2));
      return;
    }

    const report = await moveWorkouts(client, args);
    await client.query("COMMIT");
    inTransaction = false;
    console.log(JSON.stringify({
      mode: "MOVED AND COMMITTED",
      target,
      moved: report.moved,
      before: { from: publicSummary(report.before.from), to: publicSummary(report.before.to) },
      after: { from: publicSummary(report.after.from), to: publicSummary(report.after.to) },
    }, null, 2));
  } finally {
    if (inTransaction) await client.query("ROLLBACK").catch(() => {});
    await client.end().catch(() => {});
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(`Legacy workout move failed${error.code ? ` (${error.code})` : ""}: ${error.message}`);
    process.exitCode = 1;
  });
}
