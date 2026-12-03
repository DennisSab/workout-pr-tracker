import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

// #46: exercises must come back in the order they were logged.
const { parseWorkoutPayload } = await import("../lib/workout-validation.ts");

test("each set records its exercise's position, in the submitted order", () => {
  const parsed = parseWorkoutPayload({
    date: "2026-12-03",
    exercises: [
      { exerciseId: "zzz-first", sets: [{ reps: 10, weight: 50 }, { reps: 8, weight: 55 }] },
      { exerciseId: "aaa-second", sets: [{ reps: 12, weight: null }] },
    ],
  });
  assert.equal(parsed.success, true);
  assert.deepEqual(
    parsed.data.sets.map((set) => [set.exerciseId, set.exerciseOrder, set.setNumber]),
    [["zzz-first", 0, 1], ["zzz-first", 0, 2], ["aaa-second", 1, 1]]
  );
});

test("reads order by exercise position before set number, and writes save it", async () => {
  const read = await readFile(new URL("../lib/workout-read.ts", import.meta.url), "utf8");
  assert.match(read, /exerciseOrder: \{ sort: "asc", nulls: "last" \}[\s\S]*setNumber: "asc"/);
  assert.equal(read.match(/orderBy: setsInWorkoutOrder/g).length, 3);
  const write = await readFile(new URL("../lib/workout-write.ts", import.meta.url), "utf8");
  assert.match(write, /exerciseOrder: set\.exerciseOrder/);
});

test("the migration only adds a nullable column and fills it", async () => {
  const sql = (await readFile(new URL("../prisma/migrations/20261203120000_add_exercise_order/migration.sql", import.meta.url), "utf8")).replace(/--.*$/gm, "");
  assert.match(sql, /ADD COLUMN "exerciseOrder" INTEGER;/);
  assert.doesNotMatch(sql, /\b(DELETE|DROP|TRUNCATE|NOT NULL)\b/i);
  assert.match(sql, /SET "exerciseOrder" = ranked\.exercise_order/);
  assert.equal(sql.match(/^UPDATE/gm).length, 1);
});

test("the edit form loads through the shared ordered read, so saving an edit keeps the order", async () => {
  const page = await readFile(new URL("../app/workouts/[id]/edit/page.tsx", import.meta.url), "utf8");
  assert.match(page, /findUserWorkout\(prisma, userId, id\)/);
  assert.doesNotMatch(page, /prisma\.workout\./);
});
