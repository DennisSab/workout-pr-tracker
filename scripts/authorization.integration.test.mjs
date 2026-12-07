import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { registerHooks } from "node:module";
import test from "node:test";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      return nextResolve(
        new URL(`../${specifier.slice(2)}.ts`, import.meta.url).href,
        context
      );
    }
    return nextResolve(specifier, context);
  },
});

const { buildWorkoutCalendar } = await import("../lib/workout-calendar.ts");
const { buildWorkoutHistory } = await import("../lib/workout-history.ts");
const { buildProgressStats } = await import("../lib/workout-progress.ts");
const {
  unauthorizedResponse,
  workoutNotFoundResponse,
} = await import("../lib/api-responses.ts");
const {
  findUserExerciseDetails,
  findUserWorkout,
  listUserProgressWorkouts,
  listUserWorkoutDates,
  listUserWorkouts,
} = await import("../lib/workout-read.ts");
const { userIdFromSession } = await import("../lib/session-user.ts");
const {
  createWorkout,
  createWorkoutSet,
  deleteWorkout,
  updateWorkout,
  WorkoutNotFoundError,
} = await import("../lib/workout-write.ts");

const USER_A = "user-a";
const USER_B = "user-b";

function initialState() {
  return {
    exercises: [
      { id: "bench", name: "Bench Press", muscleGroup: "Chest" },
      { id: "pullup", name: "Pull Up", muscleGroup: "Back" },
      // #59: User B's private exercise. User A must never see or use it.
      { id: "b-secret", name: "B Secret Move", muscleGroup: "Back", ownerId: USER_B },
    ],
    workouts: [
      {
        id: "workout-a",
        userId: USER_A,
        date: new Date(2026, 10, 2, 12),
        notes: "A only",
      },
      {
        id: "workout-b",
        userId: USER_B,
        date: new Date(2026, 10, 3, 12),
        notes: "B only",
      },
    ],
    sets: [
      {
        id: "set-a-weighted",
        workoutId: "workout-a",
        exerciseId: "bench",
        setNumber: 1,
        reps: 5,
        weight: 80,
      },
      {
        id: "set-a-bodyweight",
        workoutId: "workout-a",
        exerciseId: "pullup",
        setNumber: 1,
        reps: 8,
        weight: null,
      },
      {
        id: "set-b",
        workoutId: "workout-b",
        exerciseId: "bench",
        setNumber: 1,
        reps: 3,
        weight: 120,
      },
    ],
  };
}

function isolatedClient({ failSetWrite = false } = {}) {
  let state = structuredClone(initialState());
  let nextId = 1;

  function enrichedWorkout(workout, source = state) {
    return {
      ...workout,
      sets: source.sets
        .filter((set) => set.workoutId === workout.id)
        .sort((a, b) => a.setNumber - b.setNumber)
        .map((set) => ({
          ...set,
          exercise: source.exercises.find(({ id }) => id === set.exerciseId),
        })),
    };
  }

  // Enough of Prisma's where syntax for the exercise queries: id, id.in,
  // ownerId (incl. null), AND and OR.
  function matchesWhere(row, where = {}) {
    return Object.entries(where).every(([key, condition]) => {
      if (key === "AND") return condition.every((part) => matchesWhere(row, part));
      if (key === "OR") return condition.some((part) => matchesWhere(row, part));
      const value = row[key] ?? null;
      if (condition !== null && typeof condition === "object" && "in" in condition) return condition.in.includes(value);
      return value === condition;
    });
  }

  function delegates(source) {
    return {
      exercise: {
        async findMany({ where, select } = {}) {
          return source.exercises
            .filter((exercise) => matchesWhere(exercise, where))
            .map((exercise) => (select ? Object.fromEntries(Object.keys(select).map((k) => [k, exercise[k] ?? null])) : { id: exercise.id }));
        },
        async findFirst(args) {
          const exercise = source.exercises.find((row) => matchesWhere(row, args.where));
          return exercise ? this.findUnique({ ...args, where: { id: exercise.id } }) : null;
        },
        async findUnique({ where, include }) {
          const exercise = source.exercises.find(({ id }) => id === where.id);
          if (!exercise) return null;
          if (!include?.sets) return { id: exercise.id };

          const userId = include.sets.where.workout.userId;
          return {
            ...exercise,
            sets: source.sets
              .filter((set) => set.exerciseId === exercise.id)
              .filter((set) =>
                source.workouts.some(
                  (workout) =>
                    workout.id === set.workoutId && workout.userId === userId
                )
              )
              .map((set) => ({
                ...set,
                workout: source.workouts.find(({ id }) => id === set.workoutId),
              })),
          };
        },
      },
      workout: {
        async findMany({ where = {} }) {
          return source.workouts
            .filter((workout) => !where.userId || workout.userId === where.userId)
            .filter((workout) => !where.date?.gte || workout.date >= where.date.gte)
            .filter((workout) => !where.date?.lt || workout.date < where.date.lt)
            .sort((a, b) => b.date.getTime() - a.date.getTime())
            .map((workout) =>
              where.date ? { date: workout.date } : enrichedWorkout(workout, source)
            );
        },
        async findFirst({ where }) {
          const workout = source.workouts.find(
            ({ id, userId }) => id === where.id && userId === where.userId
          );
          return workout ? enrichedWorkout(workout, source) : null;
        },
        async create({ data }) {
          const workout = { id: `created-${nextId++}`, ...data };
          source.workouts.push(workout);
          return { id: workout.id };
        },
        async update({ where, data }) {
          Object.assign(
            source.workouts.find(({ id }) => id === where.id),
            data
          );
        },
        async delete({ where }) {
          source.workouts = source.workouts.filter(({ id }) => id !== where.id);
        },
      },
      workoutSet: {
        async deleteMany({ where }) {
          source.sets = source.sets.filter(
            ({ workoutId }) => workoutId !== where.workoutId
          );
        },
        async createMany({ data }) {
          if (failSetWrite) throw new Error("simulated set write failure");
          source.sets.push(
            ...data.map((set) => ({ id: `set-${nextId++}`, ...set }))
          );
        },
        async create({ data }) {
          const set = { id: `set-${nextId++}`, ...data };
          source.sets.push(set);
          return set;
        },
      },
    };
  }

  return {
    get state() {
      return structuredClone(state);
    },
    exercise: {
      findMany(args) {
        return delegates(state).exercise.findMany(args);
      },
      findUnique(args) {
        return delegates(state).exercise.findUnique(args);
      },
      findFirst(args) {
        return delegates(state).exercise.findFirst(args);
      },
    },
    workout: {
      findMany(args) {
        return delegates(state).workout.findMany(args);
      },
      findFirst(args) {
        return delegates(state).workout.findFirst(args);
      },
    },
    async $transaction(callback) {
      const pending = structuredClone(state);
      const result = await callback(delegates(pending));
      state = pending;
      return result;
    },
  };
}

function workoutInput(overrides = {}) {
  return {
    date: new Date(2026, 10, 4, 12),
    notes: "Created by A",
    sets: [
      { exerciseId: "bench", setNumber: 1, reps: 6, weight: 85 },
      { exerciseId: "pullup", setNumber: 1, reps: 9, weight: null },
    ],
    ...overrides,
  };
}

test("anonymous sessions have no API identity", () => {
  assert.equal(userIdFromSession(null), null);
  assert.equal(userIdFromSession({}), null);
  assert.equal(unauthorizedResponse().status, 401);
  assert.equal(workoutNotFoundResponse().status, 404);
});

test("User A can create and read only their own weighted/bodyweight workout", async () => {
  const client = isolatedClient();
  const maliciousInput = workoutInput({ userId: USER_B });
  const created = await createWorkout(client, USER_A, maliciousInput);

  const stored = client.state.workouts.find(({ id }) => id === created.id);
  assert.equal(stored.userId, USER_A);

  const ownWorkout = await findUserWorkout(client, USER_A, created.id);
  assert.deepEqual(ownWorkout.sets.map(({ weight }) => weight), [85, null]);
  assert.equal(await findUserWorkout(client, USER_B, created.id), null);
});

test("User A can edit and delete their own workout", async () => {
  const client = isolatedClient();
  await updateWorkout(
    client,
    USER_A,
    "workout-a",
    workoutInput({ notes: "A edited" })
  );
  assert.equal(
    client.state.workouts.find(({ id }) => id === "workout-a").notes,
    "A edited"
  );

  await deleteWorkout(client, USER_A, "workout-a");
  assert.equal(client.state.workouts.some(({ id }) => id === "workout-a"), false);
  assert.equal(client.state.sets.some(({ workoutId }) => workoutId === "workout-a"), false);
});

test("User B cannot read, edit, delete, or add sets to User A's workout", async () => {
  const client = isolatedClient();
  const before = client.state;
  assert.equal(await findUserWorkout(client, USER_B, "workout-a"), null);

  for (const operation of [
    () => updateWorkout(client, USER_B, "workout-a", workoutInput()),
    () => deleteWorkout(client, USER_B, "workout-a"),
    () =>
      createWorkoutSet(client, USER_B, {
        workoutId: "workout-a",
        exerciseId: "bench",
        setNumber: 2,
        reps: 5,
        weight: 90,
      }),
  ]) {
    await assert.rejects(operation, (error) => error instanceof WorkoutNotFoundError);
  }

  assert.deepEqual(client.state, before);
});

test("the workout item route exposes no legacy destructive POST handler", async () => {
  const source = await readFile(
    new URL("../app/api/workouts/[id]/route.ts", import.meta.url),
    "utf8"
  );
  assert.doesNotMatch(source, /export async function POST\s*\(/);
  assert.match(source, /export async function DELETE\s*\(/);
});

test("the exercise route can't change the shared catalog and requires a session", async () => {
  const source = await readFile(
    new URL("../app/api/exercises/route.ts", import.meta.url),
    "utf8"
  );
  for (const method of ["PUT", "PATCH", "DELETE"]) {
    assert.doesNotMatch(
      source,
      new RegExp(`export\\s+(async\\s+)?(function|const)\\s+${method}\\b`),
      `${method} must not be exported from the exercise route`
    );
  }
  assert.match(source, /export async function GET\s*\(/);
  // POST only creates a private exercise for the session user (#59).
  assert.match(source, /export async function POST\s*\(/);
  assert.match(source, /createCustomExercise\(prisma, userId, parsed\.data\)/);
  assert.equal((source.match(/if \(!userId\) \{\s*return unauthorizedResponse\(\);/g) ?? []).length, 2);
});

test("exercise writes exist only for a user's private exercises", async () => {
  const { readdir } = await import("node:fs/promises");
  const writes = /\.exercise\.(create|createMany|createManyAndReturn|upsert|update|updateMany|delete|deleteMany)\s*\(/g;
  // The shared catalog changes only through migrations; app code may only
  // create the session user's own exercise or delete them with the account.
  const allowed = {
    "lib/exercise-catalog.ts": [/\.exercise\.create\(\{\s*data: \{ name: input\.name, muscleGroup: input\.muscleGroup, ownerId: userId \}/],
    "lib/account-data.ts": [/\.exercise\.deleteMany\(\{ where: \{ ownerId: userId \} \}\)/],
  };
  const offenders = [];

  for (const dir of ["app", "components", "lib"]) {
    const root = new URL(`../${dir}/`, import.meta.url);
    for (const entry of await readdir(root, { recursive: true })) {
      if (!/\.(ts|tsx|mjs|js)$/.test(entry)) continue;
      const file = `${dir}/${entry}`;
      const source = await readFile(new URL(entry, root), "utf8");
      const found = source.match(writes)?.length ?? 0;
      if (found === 0) continue;
      const patterns = allowed[file];
      if (!patterns || found !== patterns.length || !patterns.every((pattern) => pattern.test(source))) {
        offenders.push(file);
      }
    }
  }

  assert.deepEqual(offenders, [], "only user-scoped private exercise writes are allowed");
});

test("User A can't list, log, add a set to, or open User B's private exercise", async () => {
  const { listExerciseOptions } = await import("../lib/exercise-catalog.ts");
  const { InvalidExerciseReferencesError } = await import("../lib/workout-write.ts");
  const client = isolatedClient();

  const aSees = (await listExerciseOptions(client, USER_A)).map(({ id }) => id);
  assert.ok(!aSees.includes("b-secret"), "A's list must not include B's exercise");
  assert.ok(aSees.includes("bench") && aSees.includes("pullup"), "A still sees the shared catalog");
  const bSees = await listExerciseOptions(client, USER_B);
  assert.deepEqual(bSees.find(({ id }) => id === "b-secret"), { id: "b-secret", name: "B Secret Move", muscleGroup: "Back", custom: true });

  await assert.rejects(
    createWorkout(client, USER_A, { date: new Date(2026, 10, 9, 12), notes: null, sets: [{ exerciseId: "b-secret", setNumber: 1, reps: 5, weight: 10 }] }),
    InvalidExerciseReferencesError
  );
  await assert.rejects(
    updateWorkout(client, USER_A, "workout-a", { date: new Date(2026, 10, 2, 12), notes: null, sets: [{ exerciseId: "b-secret", setNumber: 1, reps: 5, weight: 10 }] }),
    InvalidExerciseReferencesError
  );
  await assert.rejects(
    createWorkoutSet(client, USER_A, { workoutId: "workout-a", exerciseId: "b-secret", setNumber: 2, reps: 5, weight: 10 }),
    InvalidExerciseReferencesError
  );
  assert.equal(await findUserExerciseDetails(client, USER_A, "b-secret"), null);
  assert.equal(client.state.sets.filter(({ exerciseId }) => exerciseId === "b-secret").length, 0, "nothing was written");

  // B can use their own exercise.
  await createWorkout(client, USER_B, { date: new Date(2026, 10, 9, 12), notes: null, sets: [{ exerciseId: "b-secret", setNumber: 1, reps: 5, weight: 10 }] });
  assert.equal((await findUserExerciseDetails(client, USER_B, "b-secret")).sets.length, 1);
});

test("dashboard, history, calendar, progress, and exercise details isolate users", async () => {
  const client = isolatedClient();
  const start = new Date(2026, 10, 1);
  const end = new Date(2026, 10, 5);

  const dates = await listUserWorkoutDates(client, USER_A, start, end);
  assert.deepEqual(dates.map(({ date }) => date.getDate()), [2]);
  assert.equal(buildWorkoutCalendar(dates.map(({ date }) => date), new Date(2026, 10, 4)).gymDays, 1);

  const historyRows = await listUserWorkouts(client, USER_A);
  const history = buildWorkoutHistory(historyRows);
  assert.deepEqual(history.map(({ id }) => id), ["workout-a"]);

  const progressRows = await listUserProgressWorkouts(client, USER_A);
  const progress = buildProgressStats(progressRows);
  assert.equal(progress.find(({ exerciseId }) => exerciseId === "bench").personalRecord, 80);

  const exercise = await findUserExerciseDetails(client, USER_A, "bench");
  assert.deepEqual(exercise.sets.map(({ workoutId }) => workoutId), ["workout-a"]);
});

test("failed replacement set writes roll back owner metadata and sets", async () => {
  const client = isolatedClient({ failSetWrite: true });
  await assert.rejects(
    updateWorkout(client, USER_A, "workout-a", workoutInput({ notes: "must roll back" })),
    /simulated set write failure/
  );

  const state = client.state;
  assert.equal(state.workouts.find(({ id }) => id === "workout-a").notes, "A only");
  assert.deepEqual(
    state.sets
      .filter(({ workoutId }) => workoutId === "workout-a")
      .map(({ id }) => id),
    ["set-a-weighted", "set-a-bodyweight"]
  );
});
