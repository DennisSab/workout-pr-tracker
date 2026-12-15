"use client";

import { useId, useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight, History, Plus, X } from "lucide-react";
import { suggestedWorkoutIndex, type RecentWorkout } from "@/lib/recent-workouts";

type LastWorkoutsDialogProps = {
  workouts: RecentWorkout[];
  todayNotes: string;
  todayExerciseIds: string[];
  onAdd: (exerciseIds: string[]) => void;
};

/**
 * "What did I do last Push day?" (#67): a pop-up with one previous workout's
 * exercises in the order they were done. Opens on the best match for today
 * and pages through the last few workouts. Native <dialog>, like the picker.
 */
export default function LastWorkoutsDialog({
  workouts,
  todayNotes,
  todayExerciseIds,
  onAdd,
}: LastWorkoutsDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [index, setIndex] = useState(0);

  if (workouts.length === 0) return null;

  const workout = workouts[Math.min(index, workouts.length - 1)];
  const doneToday = new Set(todayExerciseIds);
  const missing = workout.exercises.filter((exercise) => !doneToday.has(exercise.id));
  const older = index < workouts.length - 1;
  const newer = index > 0;

  function open() {
    setIndex(suggestedWorkoutIndex(workouts, todayNotes, todayExerciseIds));
    dialog.current?.showModal();
  }

  const navButton =
    "flex min-h-11 min-w-11 items-center justify-center rounded-lg text-gray-300 transition hover:bg-gray-800 disabled:opacity-30";

  return (
    <>
      <button
        type="button"
        onClick={open}
        aria-haspopup="dialog"
        className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-gray-700 px-4 font-medium text-gray-200 transition hover:bg-gray-800"
      >
        <History aria-hidden="true" size={18} />
        Last workouts
      </button>

      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        className="m-0 mt-auto max-h-[85dvh] w-full max-w-full rounded-t-2xl border-t border-gray-800 bg-gray-950 p-0 text-white backdrop:bg-black/70 md:m-auto md:max-w-lg md:rounded-2xl md:border"
      >
        <div className="flex max-h-[85dvh] flex-col pb-[env(safe-area-inset-bottom)]">
          <div className="flex items-center gap-1 border-b border-gray-800 p-2">
            <button
              type="button"
              onClick={() => setIndex(index + 1)}
              disabled={!older}
              aria-label="Older workout"
              className={navButton}
            >
              <ChevronLeft aria-hidden="true" size={20} />
            </button>
            <div className="min-w-0 flex-1 text-center">
              <h2 id={titleId} className="truncate text-lg font-semibold">
                {workout.label || "Workout"}
              </h2>
              <p className="text-sm text-gray-400">
                {workout.dateLabel}
                {index === 0 ? " · most recent" : ""}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIndex(index - 1)}
              disabled={!newer}
              aria-label="Newer workout"
              className={navButton}
            >
              <ChevronRight aria-hidden="true" size={20} />
            </button>
            <button
              type="button"
              onClick={() => dialog.current?.close()}
              aria-label="Close"
              className={navButton}
            >
              <X aria-hidden="true" size={20} />
            </button>
          </div>

          <ol className="flex-1 overflow-y-auto p-2">
            {workout.exercises.map((exercise, position) => {
              const done = doneToday.has(exercise.id);
              return (
                <li key={exercise.id} className="flex items-center gap-3 rounded-lg px-2 py-2">
                  <span className="w-5 shrink-0 text-right text-sm text-gray-500">{position + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className={`font-medium ${done ? "text-gray-400" : "text-white"}`}>{exercise.name}</p>
                    <p className="text-sm text-gray-400">{exercise.summary}</p>
                  </div>
                  {done ? (
                    <span className="flex shrink-0 items-center gap-1 text-sm text-green-400">
                      <Check aria-hidden="true" size={16} />
                      Today
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        onAdd([exercise.id]);
                        dialog.current?.close();
                      }}
                      aria-label={`Add ${exercise.name}`}
                      className="flex min-h-11 shrink-0 items-center gap-1 rounded-lg bg-gray-800 px-3 text-sm font-medium text-gray-100 transition hover:bg-gray-700"
                    >
                      <Plus aria-hidden="true" size={16} />
                      Add
                    </button>
                  )}
                </li>
              );
            })}
          </ol>

          {missing.length > 1 ? (
            <div className="border-t border-gray-800 p-2">
              <button
                type="button"
                onClick={() => {
                  onAdd(missing.map((exercise) => exercise.id));
                  dialog.current?.close();
                }}
                className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 font-semibold text-white transition hover:bg-blue-700"
              >
                <Plus aria-hidden="true" size={18} />
                Add all {missing.length}
              </button>
            </div>
          ) : null}

          <p className="border-t border-gray-800 px-4 py-2 text-center text-xs text-gray-500">
            {index + 1} of {workouts.length}
          </p>
        </div>
      </dialog>
    </>
  );
}
