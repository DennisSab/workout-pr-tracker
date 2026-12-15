// "Last workouts" pop-up on the new-workout form (#67). Pure and unit tested.
import { describeSets } from "@/lib/last-performance";

export const RECENT_WORKOUT_LIMIT = 10;

export type RecentWorkout = {
  id: string;
  dateLabel: string;
  /** First line of the notes, e.g. "Push"; empty when there are no notes. */
  label: string;
  exercises: Array<{ id: string; name: string; summary: string }>;
};

type HistoryWorkout = {
  id: string;
  date: Date;
  notes: string | null;
  sets: Array<{
    weight: number | null;
    reps: number;
    exercise: { id: string; name: string };
  }>;
};

/**
 * The newest workouts, each with its exercises in the order they were done.
 * Expects every workout's sets already in workout order (exercise order,
 * then set number), as `listUserProgressWorkouts` returns them.
 */
export function buildRecentWorkouts(
  workouts: HistoryWorkout[],
  formatDate: (date: Date) => string,
  limit = RECENT_WORKOUT_LIMIT
): RecentWorkout[] {
  return [...workouts]
    .sort((a, b) => b.date.getTime() - a.date.getTime())
    .filter((workout) => workout.sets.length > 0)
    .slice(0, limit)
    .map((workout) => {
      const byExercise = new Map<string, { name: string; sets: Array<{ weight: number | null; reps: number }> }>();
      for (const set of workout.sets) {
        const entry = byExercise.get(set.exercise.id) ?? { name: set.exercise.name, sets: [] };
        entry.sets.push({ weight: set.weight, reps: set.reps });
        byExercise.set(set.exercise.id, entry);
      }
      return {
        id: workout.id,
        dateLabel: formatDate(workout.date),
        label: workoutLabel(workout.notes),
        exercises: [...byExercise].map(([id, { name, sets }]) => ({ id, name, summary: describeSets(sets) })),
      };
    });
}

/** "Push\nfelt strong" → "Push"; long first lines are cut. */
export function workoutLabel(notes: string | null) {
  const firstLine = (notes ?? "").split("\n")[0].trim();
  return firstLine.length > 40 ? `${firstLine.slice(0, 39)}…` : firstLine;
}

const normalize = (text: string) => text.toLowerCase().replace(/\s+/g, " ").trim();

/**
 * Which workout the pop-up opens on:
 * 1. the newest one whose label matches today's notes ("push" → "Push"),
 * 2. else the one sharing the most exercises with today's form (newest wins ties),
 * 3. else the newest.
 */
export function suggestedWorkoutIndex(
  workouts: RecentWorkout[],
  todayNotes: string,
  todayExerciseIds: string[]
) {
  const todayLabel = normalize(workoutLabel(todayNotes));
  if (todayLabel) {
    const byLabel = workouts.findIndex((workout) => normalize(workout.label) === todayLabel);
    if (byLabel !== -1) return byLabel;
  }

  const chosen = new Set(todayExerciseIds.filter(Boolean));
  let best = 0;
  let bestOverlap = 0;
  workouts.forEach((workout, index) => {
    const overlap = workout.exercises.filter((exercise) => chosen.has(exercise.id)).length;
    if (overlap > bestOverlap) {
      best = index;
      bestOverlap = overlap;
    }
  });
  return best;
}

type FormExercise = { exerciseId: string; sets: Array<{ weight: string | null; reps: string }> };

/**
 * Adds exercises from a previous workout to today's form, in order, skipping
 * ones already there. An untouched empty block at the end is filled first
 * instead of being left blank. `shapeSets` gives each new block its rows
 * (the last-time hints). Returns the new list and where the first added
 * block is, for scrolling.
 */
export function appendExercises<T extends FormExercise>(
  exercises: T[],
  exerciseIds: string[],
  shapeSets: (base: T["sets"], exerciseId: string) => T["sets"]
): { exercises: T[]; firstAdded: number } {
  const present = new Set(exercises.map((exercise) => exercise.exerciseId).filter(Boolean));
  const toAdd = [...new Set(exerciseIds)].filter((id) => id && !present.has(id));
  const next = [...exercises];
  const last = next.at(-1);
  const lastIsEmpty =
    !!last && last.exerciseId === "" && last.sets.every((set) => !set.weight && !set.reps);
  if (lastIsEmpty) next.pop();
  const firstAdded = toAdd.length === 0 ? -1 : next.length;
  for (const [index, exerciseId] of toAdd.entries()) {
    const base = index === 0 && lastIsEmpty ? last.sets : ([{ weight: "", reps: "" }] as T["sets"]);
    next.push({ exerciseId, sets: shapeSets(base, exerciseId) } as T);
  }
  if (toAdd.length === 0 && lastIsEmpty) next.push(last);
  return { exercises: next, firstAdded };
}
