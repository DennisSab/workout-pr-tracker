import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const {
  DRAFT_MAX_AGE_MS,
  draftStorageKey,
  isBlankWorkout,
  parseDraft,
  readDraft,
  removeAllDrafts,
  restoreDraftValues,
  serializeDraft,
  shouldKeepDraft,
  writeDraft,
} = await import("../lib/workout-draft.ts");

// #65: iOS closed the app in the background and a half-logged workout was lost.

const NOW = Date.UTC(2026, 11, 9, 18, 0);
const blank = { date: "", notes: "", exercises: [{ exerciseId: "", sets: [{ weight: "", reps: "" }] }] };
const logged = {
  date: "2026-12-09",
  notes: "",
  exercises: [
    { exerciseId: "bench", sets: [{ weight: "70", reps: "10" }, { weight: "72.5", reps: "8" }] },
    { exerciseId: "pullup", sets: [{ weight: null, reps: "12" }] },
  ],
};

function fakeStorage(entries = {}) {
  const map = new Map(Object.entries(entries));
  return {
    map,
    get length() { return map.size; },
    key: (index) => [...map.keys()][index] ?? null,
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => { map.set(key, String(value)); },
    removeItem: (key) => { map.delete(key); },
  };
}

test("a saved draft comes back exactly as it was", () => {
  assert.deepEqual(parseDraft(serializeDraft(logged, NOW), NOW + 10 * 60_000), { savedAt: NOW, values: logged });
});

test("drafts are per user and per form", () => {
  const keys = new Set([
    draftStorageKey("user-a"),
    draftStorageKey("user-b"),
    draftStorageKey("user-a", "w1"),
    draftStorageKey("user-a", "w2"),
  ]);
  assert.equal(keys.size, 4);
});

test("old, future, corrupt or wrong-shape drafts are ignored", () => {
  const good = JSON.parse(serializeDraft(logged, NOW));
  const bad = [
    null,
    "",
    "not json",
    "[]",
    "42",
    JSON.stringify({ ...good, v: 2 }),
    JSON.stringify({ ...good, savedAt: "yesterday" }),
    JSON.stringify({ ...good, values: { ...logged, exercises: [] } }),
    JSON.stringify({ ...good, values: { ...logged, exercises: [{ exerciseId: 5, sets: [] }] } }),
    JSON.stringify({ ...good, values: { ...logged, exercises: [{ exerciseId: "a", sets: [{ weight: 70, reps: "1" }] }] } }),
    JSON.stringify({ ...good, values: { ...logged, notes: "x".repeat(5000) } }),
  ];
  for (const raw of bad) assert.equal(parseDraft(raw, NOW), null, String(raw).slice(0, 60));
  assert.equal(parseDraft(serializeDraft(logged, NOW - DRAFT_MAX_AGE_MS - 1), NOW), null, "too old");
  assert.equal(parseDraft(serializeDraft(logged, NOW + 5 * 60_000), NOW), null, "from the future");
});

test("a blank form or an untouched edit form is not kept", () => {
  assert.equal(isBlankWorkout(blank), true);
  assert.equal(shouldKeepDraft(blank, blank), false);
  assert.equal(shouldKeepDraft(logged, logged), false, "edit form opened but not changed");
  assert.equal(shouldKeepDraft(logged, blank), true);
  assert.equal(shouldKeepDraft({ ...blank, notes: "legs" }, blank), true);
  const oneRep = { ...blank, exercises: [{ exerciseId: "", sets: [{ weight: "", reps: "5" }] }] };
  assert.equal(shouldKeepDraft(oneRep, blank), true);
});

test("exercises that no longer exist are cleared on restore", () => {
  const restored = restoreDraftValues(logged, new Set(["bench"]));
  assert.equal(restored.exercises[0].exerciseId, "bench");
  assert.equal(restored.exercises[1].exerciseId, "");
  assert.deepEqual(restored.exercises[1].sets, logged.exercises[1].sets, "typed sets are kept");
});

test("storage helpers never throw, even when storage is blocked or full", () => {
  const broken = {
    length: 1,
    key: () => { throw new Error("blocked"); },
    getItem: () => { throw new Error("blocked"); },
    setItem: () => { throw new Error("QuotaExceededError"); },
    removeItem: () => { throw new Error("blocked"); },
  };
  assert.equal(readDraft(broken, "k", NOW), null);
  assert.doesNotThrow(() => writeDraft(broken, "k", logged, NOW));
  assert.doesNotThrow(() => removeAllDrafts(broken));
  assert.equal(readDraft(null, "k", NOW), null);
});

test("deleting the account removes every draft and nothing else", () => {
  const storage = fakeStorage({ theme: "dark" });
  writeDraft(storage, draftStorageKey("user-a"), logged, NOW);
  writeDraft(storage, draftStorageKey("user-a", "w1"), logged, NOW);
  writeDraft(storage, draftStorageKey("user-b"), logged, NOW);
  removeAllDrafts(storage);
  assert.deepEqual([...storage.map.keys()], ["theme"]);
});

test("the workout form saves, restores and clears its draft", async () => {
  const form = await readFile(new URL("../components/ui/workouts/WorkoutForm.tsx", import.meta.url), "utf8");
  assert.match(form, /readDraft\(deviceStorage\(\), draftKey/, "restores on open");
  assert.match(form, /writeDraft\(deviceStorage\(\), draftKey/, "saves on change");
  // The draft is cleared only after the server accepted the workout.
  const okCheck = form.indexOf("if (!response.ok)");
  const clear = form.indexOf("removeDraft(deviceStorage(), draftKey);", form.indexOf("Saved on the server"));
  assert.ok(okCheck > 0 && clear > okCheck, "draft cleared after a successful save");
  for (const page of ["../app/workouts/new/page.tsx", "../app/workouts/[id]/edit/page.tsx"]) {
    assert.match(await readFile(new URL(page, import.meta.url), "utf8"), /draftKey=\{draftStorageKey\(userId/, page);
  }
});
