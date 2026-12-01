import assert from "node:assert/strict";
import test from "node:test";
import {
  maskEmail,
  moveWorkouts,
  parseArgs,
  validateMove,
} from "./move-legacy-workouts.mjs";

const LEGACY = "legacy-user";
const OWNER = "owner-user";
const OTHER = "other-user";

// Minimal in-memory stand-in for pg.Client that understands the queries the
// script sends. It lets the transaction logic run without a database.
function fakeClient({ users, accounts, workouts, sets, onUpdate } = {}) {
  const state = { users, accounts, workouts, sets, queries: [] };

  function summary(id) {
    const user = state.users.find((u) => u.id === id);
    if (!user) return undefined;
    const own = state.workouts.filter((w) => w.userId === id);
    const ownIds = new Set(own.map((w) => w.id));
    const dates = own.map((w) => w.date).sort();
    return {
      id,
      email: user.email,
      googleAccounts: state.accounts.filter((a) => a.userId === id && a.provider === "google").length,
      workouts: own.length,
      sets: state.sets.filter((s) => ownIds.has(s.workoutId)).length,
      firstWorkout: dates[0] ?? null,
      lastWorkout: dates.at(-1) ?? null,
    };
  }

  return {
    state,
    async query(sql, params = []) {
      state.queries.push(sql);
      if (sql.includes("FOR UPDATE")) {
        return { rows: state.workouts.filter((w) => params[0].includes(w.userId)) };
      }
      if (sql.startsWith("UPDATE")) {
        const [from, to] = params;
        let rowCount = 0;
        for (const workout of state.workouts) {
          if (workout.userId === from) {
            workout.userId = to;
            rowCount += 1;
          }
        }
        return { rowCount: onUpdate ? onUpdate(rowCount) : rowCount };
      }
      if (sql.includes('FROM public."User" u')) {
        return { rows: params[0].map(summary).filter(Boolean) };
      }
      throw new Error(`Unexpected query: ${sql}`);
    },
  };
}

function seed() {
  return {
    users: [
      { id: LEGACY, email: null },
      { id: OWNER, email: "owner@example.com" },
      { id: OTHER, email: "friend@example.com" },
    ],
    accounts: [
      { userId: OWNER, provider: "google" },
      { userId: OTHER, provider: "google" },
    ],
    workouts: [
      { id: "w1", userId: LEGACY, date: "2026-06-01" },
      { id: "w2", userId: LEGACY, date: "2026-06-08" },
      { id: "w3", userId: OWNER, date: "2026-11-30" },
      { id: "w4", userId: OTHER, date: "2026-11-30" },
    ],
    sets: [
      { workoutId: "w1" }, { workoutId: "w1" }, { workoutId: "w2" },
      { workoutId: "w3" }, { workoutId: "w4" },
    ],
  };
}

test("parseArgs: list, dry run and apply", () => {
  assert.deepEqual(parseArgs(["--list"]), { mode: "list" });
  assert.deepEqual(parseArgs(["--from", "a", "--to", "b"]), { mode: "dry-run", from: "a", to: "b" });
  assert.deepEqual(
    parseArgs(["--from", "a", "--to", "b", "--apply", "--expect-workouts", "24", "--confirm-project", "ref"]),
    { mode: "apply", from: "a", to: "b", expectWorkouts: 24, confirmProject: "ref" }
  );
});

test("parseArgs: refuses incomplete or ambiguous input", () => {
  assert.throws(() => parseArgs([]));
  assert.throws(() => parseArgs(["--from", "a"]));
  assert.throws(() => parseArgs(["--from", "a", "--to", "a"]), /different/);
  assert.throws(() => parseArgs(["--list", "--from", "a"]), /--list/);
  assert.throws(() => parseArgs(["--from", "a", "--to", "b", "--apply"]), /expect-workouts/);
  assert.throws(() => parseArgs(["--from", "a", "--to", "b", "--apply", "--expect-workouts", "0", "--confirm-project", "r"]), /expect-workouts/);
  assert.throws(() => parseArgs(["--from", "a", "--to", "b", "--apply", "--expect-workouts", "3"]), /confirm-project/);
  assert.throws(() => parseArgs(["--from", "a", "--to", "b", "--expect-workouts", "3"]), /only used with --apply/);
  assert.throws(() => parseArgs(["--from", "--to", "b"]), /needs a value/);
  assert.throws(() => parseArgs(["--force"]), /Unknown/);
});

test("maskEmail hides the local part", () => {
  assert.equal(maskEmail("someone@example.com"), "s***@example.com");
  assert.equal(maskEmail(null), null);
  assert.equal(maskEmail("broken"), "***");
});

test("validateMove: only legacy → Google user with workouts", () => {
  const legacy = { id: LEGACY, email: null, googleAccounts: 0, workouts: 2 };
  const owner = { id: OWNER, email: "o@x.com", googleAccounts: 1, workouts: 1 };
  assert.doesNotThrow(() => validateMove(legacy, owner));
  assert.throws(() => validateMove(undefined, owner), /--from/);
  assert.throws(() => validateMove(legacy, undefined), /--to/);
  assert.throws(() => validateMove({ ...legacy, email: "x@y.z" }, owner), /legacy/);
  assert.throws(() => validateMove({ ...legacy, googleAccounts: 1 }, owner), /legacy/);
  assert.throws(() => validateMove({ ...legacy, workouts: 0 }, owner), /no workouts/);
  assert.throws(() => validateMove(legacy, { ...owner, googleAccounts: 0 }), /Google/);
});

test("moveWorkouts moves only the legacy user's workouts", async () => {
  const client = fakeClient(seed());
  const report = await moveWorkouts(client, { from: LEGACY, to: OWNER, expectWorkouts: 2 });

  assert.equal(report.moved, 2);
  assert.equal(report.after.from.workouts, 0);
  assert.equal(report.after.to.workouts, 3);
  assert.equal(report.after.to.sets, 4);
  const byUser = (id) => client.state.workouts.filter((w) => w.userId === id).map((w) => w.id);
  assert.deepEqual(byUser(OWNER), ["w1", "w2", "w3"]);
  assert.deepEqual(byUser(OTHER), ["w4"], "another user's workouts are untouched");
  assert.ok(client.state.queries[0].includes("FOR UPDATE"), "rows are locked before checking");
});

test("moveWorkouts refuses when the count changed since the dry run", async () => {
  const client = fakeClient(seed());
  await assert.rejects(
    moveWorkouts(client, { from: LEGACY, to: OWNER, expectWorkouts: 3 }),
    /Expected 3 workouts/
  );
  assert.ok(!client.state.queries.some((sql) => sql.startsWith("UPDATE")), "nothing was updated");
});

test("moveWorkouts refuses a target without a Google account", async () => {
  const data = seed();
  data.accounts = data.accounts.filter((a) => a.userId !== OWNER);
  const client = fakeClient(data);
  await assert.rejects(
    moveWorkouts(client, { from: LEGACY, to: OWNER, expectWorkouts: 2 }),
    /Google/
  );
});

test("moveWorkouts throws if the update count is wrong, so the caller rolls back", async () => {
  const client = fakeClient({ ...seed(), onUpdate: () => 1 });
  await assert.rejects(
    moveWorkouts(client, { from: LEGACY, to: OWNER, expectWorkouts: 2 }),
    /Moved 1 workouts, expected 2/
  );
});
