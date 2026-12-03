// "Last time" hints for the new-workout form (#42). Pure and unit-tested.
import type { WorkoutFormSet } from "@/lib/workout-types";

export type LastPerformance = {
  dateLabel: string;
  sets: Array<{ weight: number | null; reps: number }>;
};

type HistoryWorkout = {
  date: Date;
  sets: Array<{
    setNumber: number;
    weight: number | null;
    reps: number;
    exercise: { id: string };
  }>;
};

/** The most recent session of every exercise, keyed by exercise id. */
export function buildLastPerformances(
  workouts: HistoryWorkout[],
  formatDate: (date: Date) => string
): Record<string, LastPerformance> {
  const latest: Record<string, LastPerformance> = {};
  const newestFirst = [...workouts].sort((a, b) => b.date.getTime() - a.date.getTime());

  for (const workout of newestFirst) {
    const byExercise = new Map<string, HistoryWorkout["sets"]>();
    for (const set of workout.sets) {
      byExercise.set(set.exercise.id, [...(byExercise.get(set.exercise.id) ?? []), set]);
    }
    for (const [exerciseId, sets] of byExercise) {
      if (latest[exerciseId]) continue;
      latest[exerciseId] = {
        dateLabel: formatDate(workout.date),
        sets: sets
          .sort((a, b) => a.setNumber - b.setNumber)
          .map(({ weight, reps }) => ({ weight, reps })),
      };
    }
  }
  return latest;
}

/** "70 kg × 12, 12, 10", grouping consecutive sets at the same weight. */
export function describeSets(sets: LastPerformance["sets"]): string {
  const groups: Array<{ weight: number | null; reps: number[] }> = [];
  for (const set of sets) {
    const last = groups.at(-1);
    if (last && last.weight === set.weight) last.reps.push(set.reps);
    else groups.push({ weight: set.weight, reps: [set.reps] });
  }
  return groups
    .map(({ weight, reps }) => `${weight === null ? "Bodyweight" : `${weight} kg`} × ${reps.join(", ")}`)
    .join(" · ");
}

const isUntouched = (set: WorkoutFormSet) => !set.weight && !set.reps;

/**
 * Rows to show after choosing an exercise. Only a block with nothing typed is
 * reshaped (to last time's set count and load types, still empty); anything
 * the user typed is returned as is.
 */
export function rowsForExercise(
  current: WorkoutFormSet[],
  last: LastPerformance | undefined
): WorkoutFormSet[] {
  if (!current.every(isUntouched)) return current;
  if (!last) return [{ weight: "", reps: "" }];
  return last.sets.map((set) => ({ weight: set.weight === null ? null : "", reps: "" }));
}

/** "Same as last time": fills empty fields only, adding missing rows. */
export function fillFromLast(current: WorkoutFormSet[], last: LastPerformance): WorkoutFormSet[] {
  const length = Math.max(current.length, last.sets.length);
  return Array.from({ length }, (_, index) => {
    const row = current[index] ?? { weight: "", reps: "" };
    const previous = last.sets[index];
    if (!previous) return row;
    // An untouched row takes last time's load type; otherwise keep the user's.
    if (isUntouched(row)) {
      return {
        weight: previous.weight === null ? null : String(previous.weight),
        reps: String(previous.reps),
      };
    }
    return {
      weight: row.weight === "" && previous.weight !== null ? String(previous.weight) : row.weight,
      reps: row.reps || String(previous.reps),
    };
  });
}
