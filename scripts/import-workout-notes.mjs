// Import workouts written as phone notes into one user's account (#34).
//
//   node scripts/import-workout-notes.mjs <notes.txt> --to <googleUserId> [--year 2026]
//       read-only dry run: parse, resolve exercises, check the target and dates
//   ... --apply --expect-workouts <n> --expect-sets <m> --confirm-project <ref>
//       insert everything in one transaction
//
// Exercise names in the notes are mapped to catalog names through
// data/workout-notes/exercise-aliases.json (owner-approved). Unknown names,
// missing catalog exercises, or a workout already logged on one of the dates
// stop the run. Nothing is updated or deleted.
// The target database comes from the environment and is identity-checked by
// inspectDatabaseTarget(), like the other guarded scripts.
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import nextEnv from "@next/env";
import pg from "pg";
import { verifiedPostgresConfig } from "../lib/postgres-tls.mjs";
import { inspectDatabaseTarget } from "./database-safety.mjs";

const MONTHS = [
  "january", "february", "march", "april", "may", "june",
  "july", "august", "september", "october", "november", "december",
];
const HEADER = /^([A-Za-z]+)\s+(\d{1,2})\s*-\s*(.+)$/;
const SET_LINE = /^(\d+)\s*x\s*(\d+)\s+(\d+(?:[.,]\d+)?|bw)$/i;

export function normalizeName(name) {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

// Returns [{ date: "YYYY-MM-DD", label, exercises: [{ name, line, sets: [{ reps, weight }] }] }]
export function parseWorkoutNotes(text, year) {
  const workouts = [];
  let workout = null;
  let exercise = null;

  text.split(/\r?\n/).forEach((raw, index) => {
    const lineNumber = index + 1;
    const line = raw.trim();
    if (!line || line.startsWith("#")) return;

    const header = line.match(HEADER);
    if (header && MONTHS.includes(header[1].toLowerCase())) {
      const month = MONTHS.indexOf(header[1].toLowerCase()) + 1;
      const day = Number(header[2]);
      const date = new Date(Date.UTC(year, month - 1, day));
      if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
        throw new Error(`Line ${lineNumber}: invalid date "${line}".`);
      }
      workout = {
        date: `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
        label: header[3].trim(),
        exercises: [],
      };
      workouts.push(workout);
      exercise = null;
      return;
    }

    const set = line.match(SET_LINE);
    if (set) {
      if (!exercise) throw new Error(`Line ${lineNumber}: set "${line}" has no exercise above it.`);
      const reps = Number(set[1]);
      const count = Number(set[2]);
      const weight = set[3].toLowerCase() === "bw" ? null : Number(set[3].replace(",", "."));
      if (reps < 1 || count < 1 || (weight !== null && !(weight > 0))) {
        throw new Error(`Line ${lineNumber}: reps, set count and weight must be positive ("${line}").`);
      }
      for (let i = 0; i < count; i += 1) exercise.sets.push({ reps, weight });
      return;
    }

    if (/^\d/.test(line)) throw new Error(`Line ${lineNumber}: can't read set "${line}".`);
    if (!workout) throw new Error(`Line ${lineNumber}: exercise "${line}" comes before any date.`);
    exercise = { name: line, line: lineNumber, sets: [] };
    workout.exercises.push(exercise);
  });

  if (workouts.length === 0) throw new Error("No workouts found.");
  const dates = new Set();
  for (const w of workouts) {
    if (dates.has(w.date)) throw new Error(`Two workouts on ${w.date}.`);
    dates.add(w.date);
    if (w.exercises.length === 0) throw new Error(`${w.date} has no exercises.`);
    for (const e of w.exercises) {
      if (e.sets.length === 0) throw new Error(`Line ${e.line}: "${e.name}" has no sets.`);
    }
  }
  return workouts;
}

// Maps note names to catalog names. Repeated blocks of the same exercise in a
// workout continue its set numbering.
export function resolveWorkouts(workouts, aliases) {
  const unknown = new Set();
  const resolved = workouts.map((workout) => {
    const nextSetNumber = new Map();
    const orderOf = new Map(); // catalog name -> position of its first block
    const sets = [];
    for (const exercise of workout.exercises) {
      const catalogName = aliases[normalizeName(exercise.name)];
      if (!catalogName) {
        unknown.add(exercise.name);
        continue;
      }
      if (!orderOf.has(catalogName)) orderOf.set(catalogName, orderOf.size);
      for (const set of exercise.sets) {
        const setNumber = (nextSetNumber.get(catalogName) ?? 0) + 1;
        nextSetNumber.set(catalogName, setNumber);
        sets.push({ exercise: catalogName, exerciseOrder: orderOf.get(catalogName), setNumber, reps: set.reps, weight: set.weight });
      }
    }
    return { date: workout.date, notes: workout.label, sets };
  });
  if (unknown.size) {
    throw new Error(`No alias for: ${[...unknown].join(", ")}. Add them to exercise-aliases.json after review.`);
  }
  return resolved;
}

export function summarize(resolved) {
  return {
    workouts: resolved.length,
    sets: resolved.reduce((total, workout) => total + workout.sets.length, 0),
    firstDate: resolved[0].date,
    lastDate: resolved.at(-1).date,
  };
}

const USAGE =
  "Usage: <notes.txt> --to <userId> [--year 2026] [--apply --expect-workouts <n> --expect-sets <m> --confirm-project <ref>]";

export function parseArgs(argv) {
  const options = { apply: false, year: 2026 };
  const flags = {
    "--to": "to", "--year": "year", "--expect-workouts": "expectWorkouts",
    "--expect-sets": "expectSets", "--confirm-project": "confirmProject",
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--apply") options.apply = true;
    else if (arg in flags) {
      const value = argv[i + 1];
      if (!value || value.startsWith("--")) throw new Error(`${arg} needs a value. ${USAGE}`);
      options[flags[arg]] = value;
      i += 1;
    } else if (!arg.startsWith("--") && !options.file) options.file = arg;
    else throw new Error(`Unknown argument: ${arg}. ${USAGE}`);
  }
  if (!options.file || !options.to) throw new Error(USAGE);
  options.year = Number(options.year);
  if (!Number.isInteger(options.year) || options.year < 2000) throw new Error("--year must be a year.");
  if (options.apply) {
    for (const key of ["expectWorkouts", "expectSets"]) {
      if (!/^[1-9]\d*$/.test(options[key] ?? "")) {
        throw new Error("--apply needs --expect-workouts and --expect-sets (from the dry run).");
      }
      options[key] = Number(options[key]);
    }
    if (!options.confirmProject) throw new Error("--apply needs --confirm-project <SUPABASE_PROJECT_REF>.");
  } else if (options.expectWorkouts || options.expectSets || options.confirmProject) {
    throw new Error("--expect-* and --confirm-project are only used with --apply.");
  }
  return options;
}

// Runs inside an open transaction. Throws on any problem so the caller rolls back.
export async function checkTarget(client, userId, resolved) {
  const user = (await client.query(
    `SELECT u.id, (SELECT COUNT(*)::int FROM public."Account" a
       WHERE a."userId" = u.id AND a.provider = 'google') AS "googleAccounts"
     FROM public."User" u WHERE u.id = $1`,
    [userId]
  )).rows[0];
  if (!user) throw new Error("Target user (--to) was not found.");
  if (user.googleAccounts !== 1) throw new Error("--to must be a user with exactly one Google account.");

  const names = [...new Set(resolved.flatMap((w) => w.sets.map((s) => s.exercise)))];
  const catalog = (await client.query(
    'SELECT id, name FROM public."Exercise" WHERE name = ANY($1)',
    [names]
  )).rows;
  const ids = new Map();
  for (const row of catalog) {
    if (ids.has(row.name)) throw new Error(`Catalog has duplicate "${row.name}".`);
    ids.set(row.name, row.id);
  }
  const missing = names.filter((name) => !ids.has(name));
  if (missing.length) throw new Error(`Missing from the catalog: ${missing.join(", ")}. Apply the catalog migration first.`);

  const clashes = (await client.query(
    `SELECT to_char(date, 'YYYY-MM-DD') AS day FROM public."Workout"
     WHERE "userId" = $1 AND to_char(date, 'YYYY-MM-DD') = ANY($2) ORDER BY day`,
    [userId, resolved.map((w) => w.date)]
  )).rows.map((row) => row.day);
  if (clashes.length) throw new Error(`Already logged on: ${clashes.join(", ")}. Remove those from the notes first.`);

  return ids;
}

export async function insertWorkouts(client, userId, resolved, ids) {
  for (const workout of resolved) {
    const workoutId = randomUUID();
    await client.query(
      'INSERT INTO public."Workout" (id, date, notes, "userId") VALUES ($1, $2::timestamp, $3, $4)',
      [workoutId, `${workout.date}T12:00:00`, workout.notes, userId]
    );
    for (const set of workout.sets) {
      await client.query(
        'INSERT INTO public."WorkoutSet" (id, "workoutId", "exerciseId", "setNumber", reps, weight, "exerciseOrder") VALUES ($1, $2, $3, $4, $5, $6, $7)',
        [randomUUID(), workoutId, ids.get(set.exercise), set.setNumber, set.reps, set.weight, set.exerciseOrder]
      );
    }
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const text = await readFile(args.file, "utf8");
  const aliases = JSON.parse(await readFile(new URL("../data/workout-notes/exercise-aliases.json", import.meta.url), "utf8"));
  const resolved = resolveWorkouts(parseWorkoutNotes(text, args.year), aliases);
  const totals = summarize(resolved);

  nextEnv.loadEnvConfig(process.cwd(), true);
  const target = inspectDatabaseTarget();
  if (args.apply) {
    if (args.confirmProject !== target.projectRef) throw new Error("--confirm-project does not match SUPABASE_PROJECT_REF.");
    if (args.expectWorkouts !== totals.workouts || args.expectSets !== totals.sets) {
      throw new Error(`Expected ${args.expectWorkouts} workouts / ${args.expectSets} sets, notes have ${totals.workouts} / ${totals.sets}.`);
    }
  }

  const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
  const client = new pg.Client({
    ...verifiedPostgresConfig(connectionString, { variableName: process.env.DIRECT_URL ? "DIRECT_URL" : "DATABASE_URL" }),
    connectionTimeoutMillis: 10000,
  });
  let inTransaction = false;
  try {
    await client.connect();
    await client.query(args.apply ? "BEGIN" : "BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY");
    inTransaction = true;
    await client.query("SET LOCAL lock_timeout = '5s'");
    await client.query("SET LOCAL statement_timeout = '30s'");
    const ids = await checkTarget(client, args.to, resolved);

    if (!args.apply) {
      await client.query("ROLLBACK");
      inTransaction = false;
      const perExercise = {};
      for (const w of resolved) for (const s of w.sets) perExercise[s.exercise] = (perExercise[s.exercise] ?? 0) + 1;
      console.log(JSON.stringify({
        mode: "DRY RUN (read only, nothing changed)",
        target,
        ...totals,
        workoutsByDate: resolved.map((w) => `${w.date} ${w.notes}: ${new Set(w.sets.map((s) => s.exercise)).size} exercises, ${w.sets.length} sets`),
        setsPerExercise: perExercise,
        next: `--apply --expect-workouts ${totals.workouts} --expect-sets ${totals.sets} --confirm-project ${target.projectRef}`,
      }, null, 2));
      return;
    }

    await insertWorkouts(client, args.to, resolved, ids);
    const after = (await client.query(
      `SELECT COUNT(DISTINCT w.id)::int AS workouts, COUNT(s.id)::int AS sets
       FROM public."Workout" w LEFT JOIN public."WorkoutSet" s ON s."workoutId" = w.id
       WHERE w."userId" = $1 AND to_char(w.date, 'YYYY-MM-DD') = ANY($2)`,
      [args.to, resolved.map((w) => w.date)]
    )).rows[0];
    if (after.workouts !== totals.workouts || after.sets !== totals.sets) {
      throw new Error(`After insert: ${after.workouts} workouts / ${after.sets} sets, expected ${totals.workouts} / ${totals.sets}.`);
    }
    await client.query("COMMIT");
    inTransaction = false;
    console.log(JSON.stringify({ mode: "IMPORTED AND COMMITTED", target, ...totals }, null, 2));
  } finally {
    if (inTransaction) await client.query("ROLLBACK").catch(() => {});
    await client.end().catch(() => {});
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(`Workout notes import failed${error.code ? ` (${error.code})` : ""}: ${error.message}`);
    process.exitCode = 1;
  });
}
