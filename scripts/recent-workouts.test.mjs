import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { registerHooks } from "node:module";
import test from "node:test";

registerHooks({
  resolve(specifier, context, next) {
    return specifier.startsWith("@/") ? next(new URL(`../${specifier.slice(2)}.ts`, import.meta.url).href, context) : next(specifier, context);
  },
});

const { buildRecentWorkouts, suggestedWorkoutIndex, workoutLabel, RECENT_WORKOUT_LIMIT } =
  await import("../lib/recent-workouts.ts");

// #67: "what did I do last Push day, and in what order?"

const day = (d) => new Date(`2026-12-${d}T12:00:00Z`);
const iso = (date) => date.toISOString().slice(0, 10);
const set = (id, name, weight, reps) => ({ weight, reps, exercise: { id, name } });

const push = {
  id: "w-push",
  date: day("01"),
  notes: "Push\nfelt strong",
  // Already in workout order, as listUserProgressWorkouts returns them.
  sets: [
    set("chest", "Chest Press Machine", 30, 12),
    set("chest", "Chest Press Machine", 30, 12),
    set("fly", "Pec Fly Machine", 50, 12),
    set("dips", "Dips", null, 10),
  ],
};
const pull = { id: "w-pull", date: day("03"), notes: "Pull", sets: [set("row", "Seated Row", 90, 12), set("pullup", "Pull-Up", null, 8)] };
const legs = { id: "w-legs", date: day("05"), notes: null, sets: [set("squat", "Squat", 80, 8)] };
const empty = { id: "w-empty", date: day("06"), notes: "rest", sets: [] };

test("newest first, exercises in the order they were done, with set summaries", () => {
  const recent = buildRecentWorkouts([push, legs, pull, empty], iso);
  assert.deepEqual(recent.map((workout) => workout.id), ["w-legs", "w-pull", "w-push"], "empty workouts are skipped");
  assert.deepEqual(recent[2], {
    id: "w-push",
    dateLabel: "2026-12-01",
    label: "Push",
    exercises: [
      { id: "chest", name: "Chest Press Machine", summary: "30 kg × 12, 12" },
      { id: "fly", name: "Pec Fly Machine", summary: "50 kg × 12" },
      { id: "dips", name: "Dips", summary: "Bodyweight × 10" },
    ],
  });
  assert.equal(recent[0].label, "", "no notes, no label");
});

test("keeps only the last few workouts", () => {
  const many = Array.from({ length: 25 }, (_, index) => ({ ...legs, id: `w${index}`, date: new Date(Date.UTC(2026, 10, index + 1)) }));
  const recent = buildRecentWorkouts(many, iso);
  assert.equal(recent.length, RECENT_WORKOUT_LIMIT);
  assert.equal(recent[0].id, "w24");
});

test("label is the first line of the notes, cut when long", () => {
  assert.equal(workoutLabel("  Push  \nmore"), "Push");
  assert.equal(workoutLabel(null), "");
  assert.equal(workoutLabel("x".repeat(60)).length, 40);
});

test("opens on today's label first, then on shared exercises, then on the newest", () => {
  const recent = buildRecentWorkouts([push, pull, legs], iso); // legs, pull, push
  assert.equal(suggestedWorkoutIndex(recent, "push", []), 2, "notes 'push' → last Push");
  assert.equal(suggestedWorkoutIndex(recent, "  PUSH \nday", ["row"]), 2, "label wins over exercises");
  assert.equal(suggestedWorkoutIndex(recent, "", ["chest"]), 2, "Chest Press chosen → last Push");
  assert.equal(suggestedWorkoutIndex(recent, "arms", ["row", "pullup"]), 1, "unknown label falls back to exercises");
  assert.equal(suggestedWorkoutIndex(recent, "", ["", ""]), 0, "nothing chosen → newest");
  assert.equal(suggestedWorkoutIndex([], "push", ["chest"]), 0);
});

test("the pop-up is a dialog of buttons, never a nested form", async () => {
  const dialog = await readFile(new URL("../components/ui/workouts/LastWorkoutsDialog.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(dialog, /<form/, "a nested form would submit the workout");
  assert.doesNotMatch(dialog, /type="submit"/);
  const page = await readFile(new URL("../app/workouts/new/page.tsx", import.meta.url), "utf8");
  // Same user-scoped read as the last-time hints.
  assert.match(page, /listUserProgressWorkouts\(prisma, userId\)/);
  assert.match(page, /buildRecentWorkouts\(history/);
});

test("Add all: adds what's missing, in order, filling the empty block first", async () => {
  const { appendExercises } = await import("../lib/recent-workouts.ts");
  const hint = (base, id) => [{ weight: "", reps: "" }, ...(id === "chest" ? [{ weight: "", reps: "" }] : [])].slice(0, Math.max(base.length, id === "chest" ? 2 : 1));
  const blank = [{ exerciseId: "", sets: [{ weight: "", reps: "" }] }];

  const fromBlank = appendExercises(blank, ["chest", "fly", "dips"], hint);
  assert.deepEqual(fromBlank.exercises.map((e) => e.exerciseId), ["chest", "fly", "dips"], "empty block reused, no blank left");
  assert.equal(fromBlank.firstAdded, 0);
  assert.equal(fromBlank.exercises[0].sets.length, 2, "rows shaped by last-time hints");

  const typed = [{ exerciseId: "chest", sets: [{ weight: "30", reps: "12" }] }];
  const fromTyped = appendExercises(typed, ["chest", "fly", "fly", ""], hint);
  assert.deepEqual(fromTyped.exercises.map((e) => e.exerciseId), ["chest", "fly"], "skips present, duplicates and blanks");
  assert.equal(fromTyped.exercises[0], typed[0], "existing block untouched");
  assert.equal(fromTyped.firstAdded, 1);

  const nothing = appendExercises(blank, ["", ""], hint);
  assert.equal(nothing.firstAdded, -1);
  assert.deepEqual(nothing.exercises, blank, "nothing to add leaves the form as it was");

  const halfTyped = [{ exerciseId: "", sets: [{ weight: "40", reps: "" }] }];
  assert.deepEqual(appendExercises(halfTyped, ["fly"], hint).exercises.map((e) => e.exerciseId), ["", "fly"], "a block with typed values is never overwritten");
});
