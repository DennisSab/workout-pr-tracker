import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const { buildWorkoutsCsv, csvCell, deleteUserAccount, listUserExportWorkouts, DELETE_CONFIRMATION } =
  await import("../lib/account-data.ts");

test("csvCell quotes separators and neutralises spreadsheet formulas", () => {
  assert.equal(csvCell("Push"), "Push");
  assert.equal(csvCell('a,"b"\nc'), '"a,""b""\nc"');
  for (const dangerous of ["=1+1", "+cmd", "-2", "@x"]) assert.equal(csvCell(dangerous), `'${dangerous}`);
  assert.equal(csvCell(12.5), "12.5");
});

test("buildWorkoutsCsv writes one row per set, with bodyweight marked", () => {
  const exercise = { name: "Chest Dips", muscleGroup: "Chest" };
  const csv = buildWorkoutsCsv([
    { date: new Date("2026-06-08T12:00:00Z"), notes: "Πόδια, δύσκολα", sets: [
      { setNumber: 1, reps: 8, weight: null, exercise },
      { setNumber: 2, reps: 6, weight: 12.5, exercise },
    ] },
    { date: new Date("2026-06-10T12:00:00Z"), notes: null, sets: [] },
  ]);
  assert.deepEqual(csv.trimEnd().split("\r\n"), [
    "date,notes,exercise,muscle_group,set_number,reps,weight_kg",
    '2026-06-08,"Πόδια, δύσκολα",Chest Dips,Chest,1,8,bodyweight',
    '2026-06-08,"Πόδια, δύσκολα",Chest Dips,Chest,2,6,12.5',
    "2026-06-10,,,,,,",
  ]);
});

test("export reads only the given user's workouts", async () => {
  let args;
  await listUserExportWorkouts({ workout: { findMany: async (a) => ((args = a), []) } }, "me");
  assert.deepEqual(args.where, { userId: "me" });
});

// Records every delete so we can check each one is limited to the user.
function recordingClient(calls) {
  const record = (model, method) => async (args) => (calls.push([model, method, args.where]), { count: 1 });
  const transaction = {
    workoutSet: { deleteMany: record("workoutSet", "deleteMany") },
    workout: { deleteMany: record("workout", "deleteMany") },
    exercise: { deleteMany: record("exercise", "deleteMany") },
    session: { deleteMany: record("session", "deleteMany") },
    account: { deleteMany: record("account", "deleteMany") },
    user: { delete: record("user", "delete") },
  };
  return { $transaction: (callback) => callback(transaction) };
}

test("deletion removes only this user's rows, children first, in one transaction", async () => {
  const calls = [];
  await deleteUserAccount(recordingClient(calls), "me");
  assert.deepEqual(calls, [
    ["workoutSet", "deleteMany", { workout: { userId: "me" } }],
    ["workout", "deleteMany", { userId: "me" }],
    ["exercise", "deleteMany", { ownerId: "me" }],
    ["session", "deleteMany", { userId: "me" }],
    ["account", "deleteMany", { userId: "me" }],
    ["user", "delete", { id: "me" }],
  ]);
});

test("deletion refuses an empty user id (which would match everyone)", async () => {
  const calls = [];
  for (const id of ["", undefined]) {
    await assert.rejects(deleteUserAccount(recordingClient(calls), id), /user id is required/);
  }
  assert.deepEqual(calls, []);
});

test("the delete route checks origin, session and confirmation before deleting", async () => {
  const route = await readFile(new URL("../app/api/account/route.ts", import.meta.url), "utf8");
  const order = ["rejectCrossOriginRequest(req)", "getAuthenticatedUserId()", "DELETE_CONFIRMATION)", "deleteUserAccount(prisma, userId)"]
    .map((marker) => route.indexOf(marker, route.indexOf("export async function DELETE")));
  assert.ok(order.every((index) => index > 0), String(order));
  assert.deepEqual([...order].sort((a, b) => a - b), order);
  assert.equal(DELETE_CONFIRMATION, "DELETE");
});
