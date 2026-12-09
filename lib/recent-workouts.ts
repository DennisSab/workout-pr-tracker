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
