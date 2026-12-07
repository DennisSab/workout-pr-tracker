import assert from "node:assert/strict";
import test from "node:test";

const { normalize, matches, searchExercises } = await import("../lib/exercise-search.ts");

const catalog = [
  { id: "1", name: "Pec Fly Machine", muscleGroup: "Chest" },
  { id: "2", name: "Peck Deck", muscleGroup: "Chest" },
  { id: "3", name: "Bench Press", muscleGroup: "Chest" },
  { id: "4", name: "Pull-Up", muscleGroup: "Back" },
  { id: "5", name: "Lat Pulldown", muscleGroup: "Back" },
  { id: "6", name: "Leg Press", muscleGroup: "Legs" },
  { id: "7", name: "Shoulder Press Machine", muscleGroup: "Shoulders" },
  { id: "8", name: "Mystery Move" },
];
const view = (groups) => groups.map((g) => `${g.group}: ${g.exercises.map((e) => e.name).join(", ")}`);

test("normalize ignores case, hyphens and extra spaces", () => {
  assert.equal(normalize("  Pull-Up  "), "pull up");
  assert.equal(normalize("EZ_Bar   Row"), "ez bar row");
});

test("matches ignores spaces and hyphens and needs every word", () => {
  for (const q of ["pullup", "pull up", "Pull-Up", "PULL", "lup"]) assert.ok(matches("Pull-Up", q), q);
  assert.ok(matches("Bench Press", "press bench"));
  assert.ok(!matches("Bench Press", "press leg"));
  assert.ok(matches("Anything", ""));
});

test("an empty query lists everything, grouped in the usual order", () => {
  assert.deepEqual(view(searchExercises(catalog, "")), [
    "Chest: Bench Press, Pec Fly Machine, Peck Deck",
    "Back: Lat Pulldown, Pull-Up",
    "Shoulders: Shoulder Press Machine",
    "Legs: Leg Press",
    "Other: Mystery Move",
  ]);
});

test("searching filters, drops empty groups and puts prefix matches first", () => {
  assert.deepEqual(view(searchExercises(catalog, "pec")), ["Chest: Pec Fly Machine, Peck Deck"]);
  assert.deepEqual(view(searchExercises(catalog, "pull")), ["Back: Pull-Up, Lat Pulldown"]);
  assert.deepEqual(view(searchExercises(catalog, "press")), [
    "Chest: Bench Press",
    "Shoulders: Shoulder Press Machine",
    "Legs: Leg Press",
  ]);
  assert.deepEqual(searchExercises(catalog, "zzz"), []);
});

test("search does not change the caller's list", () => {
  const copy = structuredClone(catalog);
  searchExercises(catalog, "p");
  assert.deepEqual(catalog, copy);
});

test("the user's own exercises come first, in their own group", () => {
  const withOwn = [...catalog, { id: "9", name: "Cable Fly", muscleGroup: "Chest", custom: true }];
  assert.deepEqual(view(searchExercises(withOwn, "fly")), ["My exercises: Cable Fly", "Chest: Pec Fly Machine"]);
  assert.equal(searchExercises(withOwn, "")[0].group, "My exercises");
});
