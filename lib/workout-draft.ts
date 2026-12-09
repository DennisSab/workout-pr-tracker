// Autosaved workout drafts (#65).
//
// iOS closes web apps that sit in the background, and the form used to live
// only in memory, so switching to another app for a few minutes could wipe a
// half-logged workout. The form now copies its values to the phone's own
// storage on every change and reads them back when it opens again.
//
// Everything here is pure (no `window`), so it is unit tested in Node.
import type { WorkoutFormValues } from "./workout-types";

const VERSION = 1;
const PREFIX = "workoutpr:draft:";
/** Older drafts are ignored: a forgotten one shouldn't come back weeks later. */
export const DRAFT_MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000;

// Generous limits that still stop a corrupt value from filling the form.
const MAX_EXERCISES = 50;
const MAX_SETS = 100;
const MAX_TEXT = 2000;

export type WorkoutDraft = { values: WorkoutFormValues; savedAt: number };

/** One draft per user and per form: the new-workout form, or one workout's edit form. */
export function draftStorageKey(userId: string, workoutId?: string) {
  return `${PREFIX}${userId}:${workoutId ? `edit:${workoutId}` : "new"}`;
}

/** Keys of every draft on this device, for any user. */
export function isDraftStorageKey(key: string) {
  return key.startsWith(PREFIX);
}

export function serializeDraft(values: WorkoutFormValues, savedAt: number) {
  return JSON.stringify({ v: VERSION, savedAt, values });
}

const isString = (value: unknown, max = MAX_TEXT): value is string =>
  typeof value === "string" && value.length <= max;

/**
 * Reads a stored draft back. Anything unexpected (old format, hand-edited,
 * cut short) returns null, so a bad draft can never break the form.
 */
export function parseDraft(raw: string | null, now: number): WorkoutDraft | null {
  if (!raw) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof data !== "object" || data === null) return null;
  const { v, savedAt, values } = data as Record<string, unknown>;
  if (v !== VERSION || typeof savedAt !== "number" || !Number.isFinite(savedAt)) return null;
  if (now - savedAt > DRAFT_MAX_AGE_MS || savedAt - now > 60_000) return null;
  if (typeof values !== "object" || values === null) return null;

  const { date, notes, exercises } = values as Record<string, unknown>;
  if (!isString(date, 10) || !isString(notes)) return null;
  if (!Array.isArray(exercises) || exercises.length === 0 || exercises.length > MAX_EXERCISES) {
    return null;
  }

  const parsedExercises: WorkoutFormValues["exercises"] = [];
  for (const exercise of exercises) {
    if (typeof exercise !== "object" || exercise === null) return null;
    const { exerciseId, sets } = exercise as Record<string, unknown>;
    if (!isString(exerciseId, 200)) return null;
    if (!Array.isArray(sets) || sets.length === 0 || sets.length > MAX_SETS) return null;
    const parsedSets: WorkoutFormValues["exercises"][number]["sets"] = [];
    for (const set of sets) {
      if (typeof set !== "object" || set === null) return null;
      const { weight, reps } = set as Record<string, unknown>;
      if (!(weight === null || isString(weight, 20)) || !isString(reps, 20)) return null;
      parsedSets.push({ weight, reps });
    }
    parsedExercises.push({ exerciseId, sets: parsedSets });
  }

  return { savedAt, values: { date, notes, exercises: parsedExercises } };
}

/** True when the form holds nothing the user typed or picked. */
export function isBlankWorkout(values: WorkoutFormValues) {
  return (
    values.notes.trim() === "" &&
    values.exercises.every(
      (exercise) =>
        exercise.exerciseId === "" &&
        exercise.sets.every((set) => (set.weight ?? "") === "" && set.reps === "")
    )
  );
}

export function sameWorkoutValues(a: WorkoutFormValues, b: WorkoutFormValues) {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Whether the form should be kept as a draft at all: a blank new workout or
 * an untouched edit form is not worth keeping (and its old draft is removed).
 */
export function shouldKeepDraft(values: WorkoutFormValues, initialValues: WorkoutFormValues) {
  return !isBlankWorkout(values) && !sameWorkoutValues(values, initialValues);
}

/**
 * Prepares a restored draft for this form: exercises that no longer exist
 * (for example a custom exercise deleted elsewhere) are cleared rather than
 * left pointing at nothing.
 */
export function restoreDraftValues(values: WorkoutFormValues, knownExerciseIds: Set<string>) {
  return {
    ...values,
    exercises: values.exercises.map((exercise) =>
      exercise.exerciseId === "" || knownExerciseIds.has(exercise.exerciseId)
        ? exercise
        : { ...exercise, exerciseId: "" }
    ),
  };
}

type DraftStorage = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;

/** The device's storage, or null where it is missing or blocked (private mode, server). */
export function deviceStorage(): DraftStorage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function readDraft(storage: DraftStorage | null, key: string, now: number) {
  try {
    return parseDraft(storage?.getItem(key) ?? null, now);
  } catch {
    return null;
  }
}

/** Never throws: a full or blocked storage just means no draft. */
export function writeDraft(storage: DraftStorage | null, key: string, values: WorkoutFormValues, now: number) {
  try {
    storage?.setItem(key, serializeDraft(values, now));
  } catch {
    // Nothing else to do: the form itself keeps working.
  }
}

export function removeDraft(storage: DraftStorage | null, key: string) {
  try {
    storage?.removeItem(key);
  } catch {
    // Same as above.
  }
}

/** Removes every workout draft on this device (used when the account is deleted). */
export function removeAllDrafts(storage: DraftStorage | null) {
  try {
    if (!storage) return;
    const keys: string[] = [];
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (key && isDraftStorageKey(key)) keys.push(key);
    }
    for (const key of keys) storage.removeItem(key);
  } catch {
    // Same as above.
  }
}
