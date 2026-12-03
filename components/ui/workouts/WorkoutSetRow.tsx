"use client";

import type { WorkoutFormSet } from "@/lib/workout-types";

type WorkoutSetRowProps = {
  set: WorkoutFormSet;
  setIndex: number;
  onChange: (
    setIndex: number,
    field: keyof WorkoutFormSet,
    value: string | null
  ) => void;
  onRemove: (setIndex: number) => void;
  canRemove: boolean;
  /** Last time's values for this set, shown as placeholders only. */
  hint?: { weight: number | null; reps: number };
};

// Inputs use text-base (16px): smaller text makes iOS Safari zoom in on focus.
// min-h-11 keeps every control at least 44px tall, Apple's minimum touch target.
const fieldClass =
  "min-h-11 w-full min-w-0 rounded-lg bg-gray-700 px-3 text-base text-white outline-none ring-1 ring-transparent transition placeholder:text-gray-500 focus:ring-blue-500";

export default function WorkoutSetRow({
  set,
  setIndex,
  onChange,
  onRemove,
  canRemove,
  hint,
}: WorkoutSetRowProps) {
  const setNumber = setIndex + 1;
  const isBodyweight = set.weight === null;

  return (
    <div className="rounded-xl bg-gray-900/40 p-3">
      <div className="flex items-center gap-2">
        <span className="shrink-0 text-sm font-medium text-gray-300">
          Set {setNumber}
        </span>

        <select
          aria-label={`Set ${setNumber} load type`}
          value={isBodyweight ? "bodyweight" : "weighted"}
          onChange={(event) =>
            onChange(
              setIndex,
              "weight",
              event.target.value === "bodyweight" ? null : ""
            )
          }
          className="min-h-11 min-w-0 rounded-lg bg-gray-700 px-3 text-base text-white outline-none focus:ring-1 focus:ring-blue-500"
        >
          <option value="weighted">Weighted</option>
          <option value="bodyweight">Bodyweight</option>
        </select>

        <button
          type="button"
          onClick={() => onRemove(setIndex)}
          disabled={!canRemove}
          aria-label={`Remove set ${setNumber}`}
          className="ml-auto flex size-11 shrink-0 items-center justify-center rounded-lg text-xl text-red-400 transition hover:bg-red-500/10 disabled:cursor-not-allowed disabled:text-gray-600"
        >
          ✕
        </button>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3">
        {isBodyweight ? (
          <div className="flex min-h-11 items-end pb-2.5 text-sm text-gray-400">
            Bodyweight
          </div>
        ) : (
          <label className="block">
            <span className="mb-1 block text-xs text-gray-400">Weight (kg)</span>
            <input
              aria-label={`Set ${setNumber} weight in kg`}
              inputMode="decimal"
              placeholder={String(hint?.weight ?? 0)}
              value={set.weight ?? ""}
              onChange={(event) =>
                onChange(setIndex, "weight", event.target.value)
              }
              className={fieldClass}
            />
          </label>
        )}

        <label className="block">
          <span className="mb-1 block text-xs text-gray-400">Reps</span>
          <input
            aria-label={`Set ${setNumber} reps`}
            inputMode="numeric"
            placeholder={String(hint?.reps ?? 0)}
            value={set.reps}
            onChange={(event) => onChange(setIndex, "reps", event.target.value)}
            className={fieldClass}
          />
        </label>
      </div>
    </div>
  );
}
