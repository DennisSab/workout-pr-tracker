import assert from "node:assert/strict";
import test from "node:test";

const { buildExerciseTrend, estimateOneRepMax, primaryValue } = await import("../lib/exercise-trend.ts");

const day = (d) => new Date(`2026-10-${String(d).padStart(2, "0")}T12:00:00`);
const set = (workoutId, d, reps, weight) => ({ workoutId, date: day(d), reps, weight });

test("estimateOneRepMax uses Epley and returns the lift itself for one rep", () => {
  assert.equal(estimateOneRepMax(100, 1), 100);
  assert.equal(estimateOneRepMax(100, 10), 133.3);
  assert.equal(estimateOneRepMax(70, 12), 98);
});

test("one point per session, oldest first, with top set, 1RM and volume", () => {
  const trend = buildExerciseTrend([
    set("w2", 12, 12, 60), set("w2", 12, 10, 65), set("w2", 12, 8, 65),
    set("w1", 5, 12, 50), set("w1", 5, 12, 55),
  ]);
  assert.equal(trend.bodyweightOnly, false);
  assert.deepEqual(trend.sessions.map((s) => s.workoutId), ["w1", "w2"]);
  const [first, second] = trend.sessions;
  assert.equal(first.topWeight, 55);
  assert.equal(first.topReps, 12);
  assert.equal(first.volume, 50 * 12 + 55 * 12);
  assert.equal(second.topWeight, 65);
  assert.equal(second.topReps, 10, "best reps at the top weight");
  assert.equal(second.estimatedOneRepMax, Math.max(estimateOneRepMax(60, 12), estimateOneRepMax(65, 10), estimateOneRepMax(65, 8)));
});

test("PRs: first session is the baseline; only sessions beating all earlier ones count", () => {
  const trend = buildExerciseTrend([
    set("a", 1, 10, 50), set("b", 3, 10, 55), set("c", 5, 10, 55), set("d", 7, 10, 52), set("e", 9, 8, 60),
  ]);
  assert.deepEqual(trend.sessions.map((s) => s.isPersonalRecord), [false, true, false, false, true]);
});

test("bodyweight-only exercises track reps", () => {
  const trend = buildExerciseTrend([set("a", 1, 8, null), set("a", 1, 10, null), set("b", 4, 12, null)]);
  assert.equal(trend.bodyweightOnly, true);
  assert.deepEqual(trend.sessions.map((s) => [s.topReps, s.topWeight, s.volume, s.isPersonalRecord]), [[10, null, null, false], [12, null, null, true]]);
  assert.equal(primaryValue(trend, trend.sessions[1]), 12);
});

test("mixed exercises: bodyweight-only sessions have no weight and don't break PRs", () => {
  const trend = buildExerciseTrend([set("a", 1, 10, 20), set("b", 2, 12, null), set("c", 3, 10, 25)]);
  assert.equal(trend.bodyweightOnly, false);
  assert.deepEqual(trend.sessions.map((s) => s.topWeight), [20, null, 25]);
  assert.deepEqual(trend.sessions.map((s) => s.isPersonalRecord), [false, false, true]);
  assert.equal(primaryValue(trend, trend.sessions[1]), null);
});

test("empty input gives an empty trend", () => {
  assert.deepEqual(buildExerciseTrend([]), { bodyweightOnly: true, sessions: [] });
});
