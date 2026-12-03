"use client";

import WorkoutSetRow from "@/components/ui/workouts/WorkoutSetRow";
import { describeSets, type LastPerformance } from "@/lib/last-performance";
import type {
  ExerciseOption,
  WorkoutFormExercise,
  WorkoutFormSet,
} from "@/lib/workout-types";

type WorkoutExerciseBlockProps = {
  exercise: WorkoutFormExercise;
  exerciseIndex: number;
  exerciseOptions: ExerciseOption[];
  onExerciseChange: (exerciseIndex: number, exerciseId: string) => void;
  onSetChange: (
    exerciseIndex: number,
    setIndex: number,
    field: keyof WorkoutFormSet,
    value: string | null
  ) => void;
  onAddSet: (exerciseIndex: number) => void;
  onRemoveSet: (exerciseIndex: number, setIndex: number) => void;
  onRemoveExercise: (exerciseIndex: number) => void;
  canRemoveExercise: boolean;
  lastPerformance?: LastPerformance;
  onFillFromLast: (exerciseIndex: number) => void;
};

export default function WorkoutExerciseBlock({
  exercise,
  exerciseIndex,
  exerciseOptions,
  onExerciseChange,
  onSetChange,
  onAddSet,
  onRemoveSet,
  onRemoveExercise,
  canRemoveExercise,
  lastPerformance,
  onFillFromLast,
}: WorkoutExerciseBlockProps) {
  return (
    <section className="rounded-2xl bg-gray-800 p-3 sm:p-4">
      <div className="flex items-center justify-between gap-3">
        <select
          value={exercise.exerciseId}
          onChange={(event) =>
            onExerciseChange(exerciseIndex, event.target.value)
          }
          aria-label={`Exercise ${exerciseIndex + 1}`}
          className="min-h-11 w-full min-w-0 rounded-lg bg-gray-700 px-3 text-base text-white outline-none ring-1 ring-transparent transition focus:ring-blue-500"
        >
          <option value="">Select Exercise</option>
          {exerciseOptions.map((option) => (
            <option key={option.id} value={option.id}>
              {option.name}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => onRemoveExercise(exerciseIndex)}
          disabled={!canRemoveExercise}
          className="min-h-11 shrink-0 rounded-lg px-3 text-sm text-red-400 transition hover:bg-red-500/10 disabled:cursor-not-allowed disabled:text-gray-500"
        >
          Remove
        </button>
      </div>

      {lastPerformance ? (
        <div className="mt-3 flex items-center justify-between gap-3">
          <p className="min-w-0 text-sm text-gray-400">
            Last time ({lastPerformance.dateLabel}):{" "}
            <span className="text-gray-200">{describeSets(lastPerformance.sets)}</span>
          </p>
          <button
            type="button"
            onClick={() => onFillFromLast(exerciseIndex)}
            className="min-h-11 shrink-0 rounded-lg border border-blue-500/50 px-3 text-sm font-medium text-blue-300 transition hover:bg-blue-500/10"
          >
            Same as last time
          </button>
        </div>
      ) : null}

      <div className="mt-4 space-y-3">
        {exercise.sets.map((set, setIndex) => (
          <WorkoutSetRow
            key={setIndex}
            set={set}
            hint={lastPerformance?.sets[setIndex]}
            setIndex={setIndex}
            onChange={(currentSetIndex, field, value) =>
              onSetChange(exerciseIndex, currentSetIndex, field, value)
            }
            onRemove={(currentSetIndex) =>
              onRemoveSet(exerciseIndex, currentSetIndex)
            }
            canRemove={exercise.sets.length > 1}
          />
        ))}
      </div>

      <button
        type="button"
        onClick={() => onAddSet(exerciseIndex)}
        className="mt-4 min-h-11 w-full rounded-lg bg-blue-600 px-4 py-2 font-medium text-white transition hover:bg-blue-700"
      >
        Add Set
      </button>
    </section>
  );
}
