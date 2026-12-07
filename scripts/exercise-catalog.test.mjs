import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

registerHooks({
  resolve(specifier, context, next) {
    return specifier.startsWith("@/") ? next(new URL(`../${specifier.slice(2)}.ts`, import.meta.url).href, context) : next(specifier, context);
  },
});

const {
  createCustomExercise, CustomExerciseLimitError, DuplicateExerciseError, MAX_CUSTOM_EXERCISES,
  nameKey, parseCustomExercise, visibleTo,
} = await import("../lib/exercise-catalog.ts");

test("visibleTo is the shared catalog plus the user's own", () => {
  assert.deepEqual(visibleTo("me"), { OR: [{ ownerId: null }, { ownerId: "me" }] });
});

test("nameKey ignores case, spaces, hyphens and underscores", () => {
  assert.equal(nameKey("Pull-Up"), nameKey(" pull up "));
  assert.equal(nameKey("EZ_Bar Curl"), "ezbarcurl");
});

test("parseCustomExercise cleans the name and checks the muscle group", () => {
  assert.deepEqual(parseCustomExercise({ name: "  Cable   Fly\u0007 ", muscleGroup: "Chest" }), { success: true, data: { name: "Cable Fly", muscleGroup: "Chest" } });
  for (const bad of [{ name: "x", muscleGroup: "Chest" }, { name: "a".repeat(61), muscleGroup: "Chest" }, { name: "Cable Fly", muscleGroup: "chest" }, { name: "Cable Fly" }, { muscleGroup: "Chest" }, { name: 5, muscleGroup: "Chest" }]) {
    assert.equal(parseCustomExercise(bad).success, false, JSON.stringify(bad));
  }
});

// In-memory transaction: honours the visibility where clause.
function fakeClient(rows) {
  const created = [];
  const exercise = {
    async findMany({ where }) {
      const ids = where.OR.map((c) => c.ownerId);
      return rows.filter((r) => ids.includes(r.ownerId ?? null));
    },
    async create({ data }) {
      const row = { id: `new-${created.length + 1}`, ...data };
      created.push(row);
      return { id: row.id, name: row.name, muscleGroup: row.muscleGroup };
    },
  };
  return { created, $transaction: (callback) => callback({ exercise }) };
}

const shared = { id: "pull", name: "Pull-Up", muscleGroup: "Back", ownerId: null };

test("creates a private exercise owned by the user", async () => {
  const client = fakeClient([shared]);
  const result = await createCustomExercise(client, "me", { name: "Cable Fly", muscleGroup: "Chest" });
  assert.deepEqual(result, { id: "new-1", name: "Cable Fly", muscleGroup: "Chest", custom: true });
  assert.equal(client.created[0].ownerId, "me");
});

test("a name matching a shared or own exercise returns that one instead", async () => {
  const own = { id: "mine", name: "Cable Fly", muscleGroup: "Chest", ownerId: "me" };
  const client = fakeClient([shared, own]);
  await assert.rejects(createCustomExercise(client, "me", { name: "pull up", muscleGroup: "Back" }), (error) =>
    error instanceof DuplicateExerciseError && error.existing.id === "pull" && error.existing.custom === false);
  await assert.rejects(createCustomExercise(client, "me", { name: "CABLE-FLY", muscleGroup: "Chest" }), (error) =>
    error instanceof DuplicateExerciseError && error.existing.id === "mine" && error.existing.custom === true);
  assert.equal(client.created.length, 0);
});

test("another user's private exercise with the same name doesn't block or leak", async () => {
  const theirs = { id: "theirs", name: "Cable Fly", muscleGroup: "Chest", ownerId: "someone-else" };
  const client = fakeClient([shared, theirs]);
  const result = await createCustomExercise(client, "me", { name: "Cable Fly", muscleGroup: "Chest" });
  assert.notEqual(result.id, "theirs");
});

test("each user is limited to MAX_CUSTOM_EXERCISES", async () => {
  const many = Array.from({ length: MAX_CUSTOM_EXERCISES }, (_, i) => ({ id: `e${i}`, name: `Move ${i}`, muscleGroup: "Other", ownerId: "me" }));
  await assert.rejects(createCustomExercise(fakeClient(many), "me", { name: "One More", muscleGroup: "Other" }), CustomExerciseLimitError);
});

test("an empty user id is refused", async () => {
  await assert.rejects(createCustomExercise(fakeClient([]), "", { name: "Cable Fly", muscleGroup: "Chest" }), /user id is required/);
});

test("the picker has no <form>: it lives inside the workout form", async () => {
  const { readFile } = await import("node:fs/promises");
  const source = (await readFile(new URL("../components/ui/workouts/ExercisePicker.tsx", import.meta.url), "utf8"))
    .replace(/\/\/.*$/gm, "")
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "");
  assert.doesNotMatch(source, /<form[\s>]/, "a nested form would submit the workout form too");
  assert.doesNotMatch(source, /type="submit"/);
});
