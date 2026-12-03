import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";
import {
  checkTarget,
  parseArgs,
  parseWorkoutNotes,
  resolveWorkouts,
  summarize,
} from "./import-workout-notes.mjs";

const notes = await readFile(new URL("../data/workout-notes/2026-09-19_to_2026-11-25.txt", import.meta.url), "utf8");
const aliases = JSON.parse(await readFile(new URL("../data/workout-notes/exercise-aliases.json", import.meta.url), "utf8"));

test("the Sep–Nov notes parse into 16 workouts with every exercise resolved", () => {
  const resolved = resolveWorkouts(parseWorkoutNotes(notes, 2026), aliases);
  const totals = summarize(resolved);
  assert.equal(totals.workouts, 16);
  assert.equal(totals.firstDate, "2026-09-19");
  assert.equal(totals.lastDate, "2026-11-25");
  assert.ok(totals.sets > 200);
  for (const workout of resolved) {
    assert.ok(workout.sets.length > 0, workout.date);
    assert.ok(["Upper", "Push", "Pull"].includes(workout.notes), workout.notes);
  }
});

test("the 25 Nov bench press uses the owner's correction: 12 reps at 15, 12, 30 kg", () => {
  const resolved = resolveWorkouts(parseWorkoutNotes(notes, 2026), aliases);
  const bench = resolved.find((w) => w.date === "2026-11-25").sets.filter((s) => s.exercise === "Barbell Bench Press");
  assert.deepEqual(bench.map(({ setNumber, reps, weight }) => [setNumber, reps, weight]), [[1, 12, 15], [2, 12, 12], [3, 12, 30]]);
});

test("owner-approved mappings from #34", () => {
  const map = (name) => aliases[name];
  assert.equal(map("shoulder press"), "Shoulder Press Machine");
  assert.equal(map("cable tricep pushdown"), "Straight-Bar Triceps Pushdown");
  assert.equal(map("pulley"), "Seated Cable Row");
  assert.equal(map("hammer strength"), "ISO Lateral Shoulder Press");
  assert.equal(map("tricep press"), "Triceps Press Machine");
});

test("every alias points at an exercise that exists in the catalog", async () => {
  const canonical = JSON.parse(await readFile(new URL("./canonical-exercises.json", import.meta.url), "utf8")).map((row) => row.name);
  const migrationsDir = new URL("../prisma/migrations/", import.meta.url);
  const added = [];
  for (const dir of await readdir(migrationsDir, { withFileTypes: true })) {
    if (!dir.isDirectory()) continue;
    const sql = await readFile(new URL(`${dir.name}/migration.sql`, migrationsDir), "utf8").catch(() => "");
    for (const [, name] of sql.matchAll(/\('[0-9a-f-]{36}',\s*'([^']+)',\s*'[^']+'\)/g)) added.push(name);
  }
  const catalog = new Set([...canonical, ...added]);
  for (const [alias, target] of Object.entries(aliases)) {
    if (alias.startsWith("_")) continue;
    assert.ok(catalog.has(target), `${alias} → ${target} is not in the catalog`);
  }
});

test("parser: dates, set multipliers, bodyweight and comments", () => {
  const parsed = parseWorkoutNotes("# comment\nMarch 3 - Legs\nLeg Press\n10x2 100\n8x1 bw\n", 2026);
  assert.deepEqual(parsed, [{
    date: "2026-03-03",
    label: "Legs",
    exercises: [{ name: "Leg Press", line: 3, sets: [{ reps: 10, weight: 100 }, { reps: 10, weight: 100 }, { reps: 8, weight: null }] }],
  }]);
  assert.equal(parseWorkoutNotes("May 1 - A\nX\n5x1 2,5\n", 2026)[0].exercises[0].sets[0].weight, 2.5);
});

test("parser rejects malformed notes with a line number", () => {
  assert.throws(() => parseWorkoutNotes("", 2026), /No workouts/);
  assert.throws(() => parseWorkoutNotes("Leg Press\n10x1 50", 2026), /Line 1: exercise "Leg Press" comes before any date/);
  assert.throws(() => parseWorkoutNotes("May 1 - A\n10x1 50", 2026), /Line 2: set .* has no exercise/);
  assert.throws(() => parseWorkoutNotes("May 1 - A\nX\n10 x one", 2026), /Line 3: can't read set/);
  assert.throws(() => parseWorkoutNotes("February 30 - A\nX\n1x1 5", 2026), /invalid date/);
  assert.throws(() => parseWorkoutNotes("May 1 - A\nX\n0x1 5", 2026), /positive/);
  assert.throws(() => parseWorkoutNotes("May 1 - A\nX\n1x1 5\nMay 1 - B\nY\n1x1 5", 2026), /Two workouts on 2026-05-01/);
  assert.throws(() => parseWorkoutNotes("May 1 - A\nX\nY\n1x1 5", 2026), /"X" has no sets/);
});

test("unknown exercise names stop the import", () => {
  const parsed = parseWorkoutNotes("May 1 - A\nMystery Machine\n1x1 5", 2026);
  assert.throws(() => resolveWorkouts(parsed, aliases), /No alias for: Mystery Machine/);
});

test("repeated blocks of one exercise continue set numbering", () => {
  const parsed = parseWorkoutNotes("May 1 - A\nPeck Deck\n10x1 50\nPec Fly\n10x1 40\nPeck Deck\n8x1 55", 2026);
  const sets = resolveWorkouts(parsed, aliases)[0].sets.filter((s) => s.exercise === "Peck Deck");
  assert.deepEqual(sets.map((s) => s.setNumber), [1, 2]);
});

test("parseArgs: dry run and guarded apply", () => {
  assert.deepEqual(parseArgs(["n.txt", "--to", "u"]), { apply: false, year: 2026, file: "n.txt", to: "u" });
  assert.deepEqual(
    parseArgs(["n.txt", "--to", "u", "--apply", "--expect-workouts", "16", "--expect-sets", "200", "--confirm-project", "ref"]),
    { apply: true, year: 2026, file: "n.txt", to: "u", expectWorkouts: 16, expectSets: 200, confirmProject: "ref" }
  );
  assert.throws(() => parseArgs(["n.txt"]));
  assert.throws(() => parseArgs(["n.txt", "--to", "u", "--apply", "--expect-workouts", "16"]), /expect-sets/);
  assert.throws(() => parseArgs(["n.txt", "--to", "u", "--apply", "--expect-workouts", "1", "--expect-sets", "1"]), /confirm-project/);
  assert.throws(() => parseArgs(["n.txt", "--to", "u", "--expect-sets", "1"]), /only used with --apply/);
});

function fakeClient({ googleAccounts = 1, catalog, existingDays = [] }) {
  return {
    async query(sql) {
      if (sql.includes('FROM public."User"')) return { rows: googleAccounts === null ? [] : [{ id: "u", googleAccounts }] };
      if (sql.includes('FROM public."Exercise"')) return { rows: catalog.map((name, i) => ({ id: `e${i}`, name })) };
      if (sql.includes('FROM public."Workout"')) return { rows: existingDays.map((day) => ({ day })) };
      throw new Error(`unexpected ${sql}`);
    },
  };
}

test("checkTarget refuses a non-Google user, missing catalog entries and existing dates", async () => {
  const resolved = [{ date: "2026-05-01", notes: "A", sets: [{ exercise: "Peck Deck", setNumber: 1, reps: 10, weight: 50 }] }];
  const ok = await checkTarget(fakeClient({ catalog: ["Peck Deck"] }), "u", resolved);
  assert.equal(ok.get("Peck Deck"), "e0");
  await assert.rejects(checkTarget(fakeClient({ googleAccounts: null, catalog: ["Peck Deck"] }), "u", resolved), /not found/);
  await assert.rejects(checkTarget(fakeClient({ googleAccounts: 0, catalog: ["Peck Deck"] }), "u", resolved), /Google/);
  await assert.rejects(checkTarget(fakeClient({ catalog: [] }), "u", resolved), /Missing from the catalog: Peck Deck/);
  await assert.rejects(checkTarget(fakeClient({ catalog: ["Peck Deck", "Peck Deck"] }), "u", resolved), /duplicate/);
  await assert.rejects(checkTarget(fakeClient({ catalog: ["Peck Deck"], existingDays: ["2026-05-01"] }), "u", resolved), /Already logged on: 2026-05-01/);
});
