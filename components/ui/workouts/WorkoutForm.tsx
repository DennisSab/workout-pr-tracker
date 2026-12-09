"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Spinner from "@/components/ui/Spinner";
import { getLocalCalendarDate } from "@/lib/local-date";
import { fillFromLast, rowsForExercise, type LastPerformance } from "@/lib/last-performance";
import WorkoutExerciseBlock from "@/components/ui/workouts/WorkoutExerciseBlock";
import LastWorkoutsDialog from "@/components/ui/workouts/LastWorkoutsDialog";
import type { RecentWorkout } from "@/lib/recent-workouts";
import {
  deviceStorage,
  readDraft,
  removeDraft,
  restoreDraftValues,
  shouldKeepDraft,
  writeDraft,
} from "@/lib/workout-draft";
import type {
  ExerciseOption,
  WorkoutFormSet,
  WorkoutFormValues,
} from "@/lib/workout-types";

type WorkoutFormProps = {
  mode: "create" | "edit";
  exercises: ExerciseOption[];
  initialValues: WorkoutFormValues;
  submitLabel: string;
  title: string;
  description: string;
  workoutId?: string;
  /** Only passed when creating: shows last time's sets as hints. */
  lastPerformances?: Record<string, LastPerformance>;
  /** Only passed when creating: the "Last workouts" pop-up (#67). */
  recentWorkouts?: RecentWorkout[];
  /** Where this form's unsaved draft is kept on the device (#65). */
  draftKey: string;
};

const emptySet = { weight: "", reps: "" };
const emptyExercise = { exerciseId: "", sets: [emptySet] };
const subscribeToLocalDate = () => () => {};

export default function WorkoutForm({
  mode,
  exercises: initialExercises,
  initialValues,
  submitLabel,
  title,
  description,
  workoutId,
  lastPerformances,
  recentWorkouts,
  draftKey,
}: WorkoutFormProps) {
  const router = useRouter();
  const [isSaving, setIsSaving] = useState(false);
  // Set synchronously, so a second tap can't slip in before the re-render.
  const saving = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [values, setValues] = useState<WorkoutFormValues>(initialValues);
  // Own exercises created from the picker are added here, so every exercise
  // block on the form sees them straight away.
  const [exercises, setExercises] = useState<ExerciseOption[]>(initialExercises);

  // Creates a private exercise. If it already exists (shared or own), the
  // server returns that one instead and we use it.
  async function createExercise(name: string, muscleGroup: string): Promise<ExerciseOption> {
    const response = await fetch("/api/exercises", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, muscleGroup }),
    }).catch(() => null);
    const body = (await response?.json().catch(() => null)) as
      | { exercise?: ExerciseOption; error?: string }
      | null;
    if (!response || (!response.ok && response.status !== 409) || !body?.exercise) {
      throw new Error(body?.error ?? "Couldn't create the exercise. Try again.");
    }
    const exercise = body.exercise;
    setExercises((current) =>
      current.some((option) => option.id === exercise.id) ? current : [...current, exercise]
    );
    return exercise;
  }
  const localDefaultDate = useSyncExternalStore(
    subscribeToLocalDate,
    getLocalCalendarDate,
    () => initialValues.date
  );

  // Draft autosave (#65). iOS closes the app in the background, so every
  // change is copied to the device, and the copy is read back here.
  const [draftChecked, setDraftChecked] = useState(false);
  const [restoredAt, setRestoredAt] = useState<number | null>(null);

  useEffect(() => {
    // The device's storage only exists in the browser, after the first render.
    const draft = readDraft(deviceStorage(), draftKey, Date.now());
    if (draft) {
      const known = new Set(initialExercises.map((exercise) => exercise.id));
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time restore from device storage
      setValues(restoreDraftValues(draft.values, known));
      setRestoredAt(draft.savedAt);
    } else {
      // Too old or unreadable: clear it so it doesn't linger on the device.
      removeDraft(deviceStorage(), draftKey);
    }
    setDraftChecked(true);
  }, [draftKey, initialExercises]);

  useEffect(() => {
    // Wait for the restore above, or it would overwrite the draft it reads.
    if (!draftChecked || saving.current) return;
    if (shouldKeepDraft(values, initialValues)) {
      // Pin the date to the day the workout started, so a draft restored
      // after midnight still lands on the right day.
      writeDraft(deviceStorage(), draftKey, { ...values, date: values.date || localDefaultDate }, Date.now());
    } else {
      removeDraft(deviceStorage(), draftKey);
    }
  }, [draftChecked, draftKey, initialValues, localDefaultDate, values]);

  function discardDraft() {
    removeDraft(deviceStorage(), draftKey);
    setValues(initialValues);
    setRestoredAt(null);
  }

  function updateExercise(
    exerciseIndex: number,
    updater: (
      current: WorkoutFormValues["exercises"][number]
    ) => WorkoutFormValues["exercises"][number]
  ) {
    setValues((currentValues) => ({
      ...currentValues,
      exercises: currentValues.exercises.map((exercise, index) =>
        index === exerciseIndex ? updater(exercise) : exercise
      ),
    }));
  }

  function addExercise() {
    setValues((currentValues) => ({
      ...currentValues,
      exercises: [...currentValues.exercises, { ...emptyExercise, sets: [{ ...emptySet }] }],
    }));
  }

  // From the "Last workouts" pop-up: fill the last block if it is still
  // empty, otherwise add a new one, then bring it into view.
  function addExerciseFromHistory(exerciseId: string) {
    setValues((currentValues) => {
      const exercises = [...currentValues.exercises];
      const last = exercises.at(-1);
      const lastIsEmpty =
        last && last.exerciseId === "" && last.sets.every((set) => !set.weight && !set.reps);
      const base = lastIsEmpty ? last.sets : [{ ...emptySet }];
      const block = {
        exerciseId,
        sets: lastPerformances ? rowsForExercise(base, lastPerformances[exerciseId]) : base,
      };
      if (lastIsEmpty) exercises[exercises.length - 1] = block;
      else exercises.push(block);
      return { ...currentValues, exercises };
    });
    requestAnimationFrame(() => {
      document
        .querySelector("[data-exercise-block]:last-child")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  function removeExercise(exerciseIndex: number) {
    setValues((currentValues) => {
      const nextExercises = currentValues.exercises.filter(
        (_, index) => index !== exerciseIndex
      );

      return {
        ...currentValues,
        exercises:
          nextExercises.length > 0
            ? nextExercises
            : [{ ...emptyExercise, sets: [{ ...emptySet }] }],
      };
    });
  }

  function addSet(exerciseIndex: number) {
    updateExercise(exerciseIndex, (exercise) => ({
      ...exercise,
      sets: [...exercise.sets, { ...emptySet }],
    }));
  }

  function removeSet(exerciseIndex: number, setIndex: number) {
    updateExercise(exerciseIndex, (exercise) => {
      const nextSets = exercise.sets.filter((_, index) => index !== setIndex);

      return {
        ...exercise,
        sets: nextSets.length > 0 ? nextSets : [{ ...emptySet }],
      };
    });
  }

  function updateSet(
    exerciseIndex: number,
    setIndex: number,
    field: keyof WorkoutFormSet,
    value: string | null
  ) {
    updateExercise(exerciseIndex, (exercise) => ({
      ...exercise,
      sets: exercise.sets.map((set, index) =>
        index === setIndex
          ? field === "weight" ? { ...set, weight: value } : { ...set, reps: value ?? "" }
          : set
      ),
    }));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current) return;
    saving.current = true;
    setIsSaving(true);
    setError(null);

    const endpoint =
      mode === "create" ? "/api/workouts" : `/api/workouts/${workoutId}`;
    const method = mode === "create" ? "POST" : "PUT";

    function fail(message: string) {
      setError(message);
      saving.current = false;
      setIsSaving(false);
    }

    try {
      const response = await fetch(endpoint, {
        method,
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...values,
          date: values.date || localDefaultDate,
        }),
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as
          | { error?: string }
          | null;
        fail(body?.error ?? "Unable to save workout.");
        return;
      }
    } catch {
      fail("No connection. Check Workouts before saving again.");
      return;
    }

    // Saved on the server, so the copy on the device is no longer needed.
    removeDraft(deviceStorage(), draftKey);

    // Stay in the saving state until the next page replaces this one.
    router.push("/workouts");
    router.refresh();
  }

  return (
    <main className="min-h-screen bg-gray-900 px-4 py-6 text-white sm:p-6">
      <div className="mx-auto max-w-3xl">
        <div className="mb-8">
          <h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>
          <p className="mt-2 text-gray-400">{description}</p>
        </div>

        {restoredAt !== null ? (
          <div
            role="status"
            className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-500/40 bg-blue-500/10 px-4 py-3 text-sm text-blue-100"
          >
            <span>
              Restored your unsaved workout (last change{" "}
              {new Date(restoredAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}).
            </span>
            <button
              type="button"
              onClick={discardDraft}
              className="min-h-11 rounded-lg border border-blue-400/40 px-3 font-medium text-blue-100 transition hover:bg-blue-500/20"
            >
              Discard
            </button>
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="space-y-6">
          <section className="rounded-2xl bg-gray-800 p-4">
            <div className="space-y-4">
              <div>
                <label className="mb-2 block text-sm text-gray-400">
                  Workout Date
                </label>

                <input
                  type="date"
                  value={values.date || localDefaultDate}
                  onChange={(event) =>
                    setValues((currentValues) => ({
                      ...currentValues,
                      date: event.target.value,
                    }))
                  }
                  className="block min-h-11 w-full min-w-0 appearance-none rounded-lg bg-gray-700 px-3 py-2 text-left text-base text-white outline-none ring-1 ring-transparent transition focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm text-gray-400">
                  Notes
                </label>

                <textarea
                  value={values.notes}
                  onChange={(event) =>
                    setValues((currentValues) => ({
                      ...currentValues,
                      notes: event.target.value,
                    }))
                  }
                  rows={3}
                  placeholder="Workout notes"
                  className="w-full rounded-lg bg-gray-700 px-3 py-2 text-base text-white outline-none ring-1 ring-transparent transition focus:ring-blue-500"
                />
              </div>
            </div>
          </section>

          {recentWorkouts && recentWorkouts.length > 0 ? (
            <LastWorkoutsDialog
              workouts={recentWorkouts}
              todayNotes={values.notes}
              todayExerciseIds={values.exercises.map((exercise) => exercise.exerciseId)}
              onAdd={addExerciseFromHistory}
            />
          ) : null}

          <div className="space-y-4">
            {values.exercises.map((exercise, exerciseIndex) => (
              <div key={exerciseIndex} data-exercise-block className="scroll-mt-20">
                <WorkoutExerciseBlock
                  exercise={exercise}
                  exerciseIndex={exerciseIndex}
                  exerciseOptions={exercises}
                  onCreateExercise={createExercise}
                  onExerciseChange={(index, exerciseId) =>
                    updateExercise(index, (currentExercise) => ({
                      ...currentExercise,
                      exerciseId,
                      sets: lastPerformances
                        ? rowsForExercise(currentExercise.sets, lastPerformances[exerciseId])
                        : currentExercise.sets,
                    }))
                  }
                  lastPerformance={lastPerformances?.[exercise.exerciseId]}
                  onFillFromLast={(index) => {
                    const previous = lastPerformances?.[exercise.exerciseId];
                    if (!previous) return;
                    updateExercise(index, (currentExercise) => ({
                      ...currentExercise,
                      sets: fillFromLast(currentExercise.sets, previous),
                    }));
                  }}
                  onSetChange={updateSet}
                  onAddSet={addSet}
                  onRemoveSet={removeSet}
                  onRemoveExercise={removeExercise}
                  canRemoveExercise={values.exercises.length > 1}
                />
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={addExercise}
            className="w-full rounded-lg bg-green-600 px-4 py-3 font-semibold text-white transition hover:bg-green-700"
          >
            Add Exercise
          </button>

          {error ? (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
              {error}
            </div>
          ) : null}

          <button
            type="submit"
            disabled={isSaving}
            aria-busy={isSaving}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-3 text-lg font-semibold text-white transition hover:bg-blue-700 disabled:cursor-wait disabled:bg-blue-800"
          >
            {isSaving ? <><Spinner />Saving...</> : submitLabel}
          </button>
        </form>
      </div>
    </main>
  );
}
