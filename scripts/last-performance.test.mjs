import assert from "node:assert/strict";
import test from "node:test";

const { buildLastPerformances, describeSets, rowsForExercise, fillFromLast } =
  await import("../lib/last-performance.ts");

const set = (id, setNumber, weight, reps) => ({ setNumber, weight, reps, exercise: { id } });
const day = (d) => new Date(`2026-11-${d}T12:00:00Z`);
const iso = (date) => date.toISOString().slice(0, 10);
const empty = { weight: "", reps: "" };
const last = { dateLabel: "10 Nov", sets: [{ weight: 70, reps: 12 }, { weight: null, reps: 8 }] };

test("takes each exercise's most recent session, sets in order, whatever the input order", () => {
  const result = buildLastPerformances([
    { date: day("02"), sets: [set("a", 1, 60, 10), set("b", 1, 20, 8)] },
    { date: day("10"), sets: [set("a", 2, 72.5, 9), set("a", 1, 70, 12)] },
  ], iso);
  assert.deepEqual(result.a, { dateLabel: "2026-11-10", sets: [{ weight: 70, reps: 12 }, { weight: 72.5, reps: 9 }] });
  assert.equal(result.b.dateLabel, "2026-11-02");
  assert.equal(result.c, undefined);
});

test("describeSets groups equal weights", () => {
  assert.equal(describeSets([{ weight: 70, reps: 12 }, { weight: 70, reps: 10 }, { weight: 75, reps: 8 }]), "70 kg × 12, 10 · 75 kg × 8");
  assert.equal(describeSets([{ weight: null, reps: 8 }]), "Bodyweight × 8");
});

test("choosing an exercise shapes untouched rows but leaves them empty", () => {
  assert.deepEqual(rowsForExercise([empty], last), [empty, { weight: null, reps: "" }]);
  assert.deepEqual(rowsForExercise([empty, empty, empty], undefined), [empty]);
});

test("choosing an exercise never replaces typed values", () => {
  const typed = [{ weight: "50", reps: "" }];
  assert.equal(rowsForExercise(typed, last), typed);
  assert.equal(rowsForExercise(typed, undefined), typed);
});

test("same as last time fills only what is empty", () => {
  assert.deepEqual(fillFromLast([empty], last), [{ weight: "70", reps: "12" }, { weight: null, reps: "8" }]);
  assert.deepEqual(
    fillFromLast([{ weight: "80", reps: "" }, { weight: "", reps: "5" }, { weight: "1", reps: "1" }], last),
    [{ weight: "80", reps: "12" }, { weight: "", reps: "5" }, { weight: "1", reps: "1" }]
  );
});
