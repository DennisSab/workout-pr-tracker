"use client";

import { useId, useRef, useState } from "react";
import { ArrowLeft, Check, ChevronDown, Plus, Search, X } from "lucide-react";
import Spinner from "@/components/ui/Spinner";
import { searchExercises } from "@/lib/exercise-search";
import { MUSCLE_GROUPS, nameKey } from "@/lib/exercise-names";
import type { ExerciseOption } from "@/lib/workout-types";

type ExercisePickerProps = {
  label: string;
  value: string;
  options: ExerciseOption[];
  onChange: (exerciseId: string) => void;
  /** Creates a private exercise (or returns the existing match). */
  onCreate?: (name: string, muscleGroup: string) => Promise<ExerciseOption>;
};

/**
 * Replaces the native <select> (a long wheel on iPhone) with a full-screen
 * panel: a search field and the exercises grouped by muscle group (#57).
 * Uses the native <dialog>, which handles focus, Esc and the backdrop.
 */
export default function ExercisePicker({ label, value, options, onChange, onCreate }: ExercisePickerProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const titleId = useId();
  const selected = options.find((option) => option.id === value);
  const groups = searchExercises(options, query);

  // "+ Create" is offered when the typed name isn't an exercise already.
  const [creating, setCreating] = useState<{ name: string; group: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const trimmed = query.replace(/\s+/g, " ").trim();
  const canOfferCreate =
    !!onCreate && trimmed.length >= 2 && !options.some((option) => nameKey(option.name) === nameKey(trimmed));

  function startCreate() {
    setCreateError(null);
    setCreating({ name: trimmed, group: "" });
  }

  async function saveCreate() {
    if (!onCreate || !creating || !creating.group || saving) return;
    setSaving(true);
    setCreateError(null);
    try {
      const exercise = await onCreate(creating.name, creating.group);
      choose(exercise.id);
    } catch (error) {
      setCreateError(error instanceof Error ? error.message : "Couldn't create the exercise.");
    } finally {
      setSaving(false);
    }
  }

  function open() {
    setQuery("");
    dialog.current?.showModal();
  }

  function close() {
    dialog.current?.close();
  }

  function choose(exerciseId: string) {
    onChange(exerciseId);
    close();
  }

  return (
    <>
      <button
        type="button"
        onClick={open}
        aria-haspopup="dialog"
        aria-label={`${label}: ${selected?.name ?? "not chosen"}`}
        className="flex min-h-11 w-full min-w-0 items-center justify-between gap-2 rounded-lg bg-gray-700 px-3 text-left text-base text-white outline-none ring-1 ring-transparent transition focus-visible:ring-blue-500"
      >
        <span className={`truncate ${selected ? "" : "text-gray-400"}`}>
          {selected?.name ?? "Select exercise"}
        </span>
        <ChevronDown aria-hidden="true" size={18} className="shrink-0 text-gray-400" />
      </button>

      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        onClose={() => {
          setQuery("");
          setCreating(null);
          setCreateError(null);
        }}
        className="m-0 h-dvh max-h-dvh w-full max-w-full bg-gray-950 p-0 text-white backdrop:bg-black/70 md:m-auto md:h-[80vh] md:max-w-lg md:rounded-2xl md:border md:border-gray-800"
      >
        {creating ? (
          // Not a <form>: the picker sits inside the workout form, and a nested
          // form's submit would also submit the workout.
          <div className="flex h-full flex-col gap-5 p-4 pt-[calc(1rem+env(safe-area-inset-top))]">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCreating(null)}
                aria-label="Back to search"
                className="flex size-11 shrink-0 items-center justify-center rounded-lg text-gray-300 hover:bg-gray-800"
              >
                <ArrowLeft aria-hidden="true" size={22} />
              </button>
              <h2 id={titleId} className="text-lg font-semibold">
                New exercise
              </h2>
            </div>

            <label className="block">
              <span className="mb-1 block text-sm text-gray-400">Name</span>
              <input
                value={creating.name}
                onChange={(event) => setCreating({ ...creating, name: event.target.value })}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    void saveCreate();
                  }
                }}
                maxLength={60}
                autoComplete="off"
                className="min-h-11 w-full rounded-lg bg-gray-800 px-3 text-base text-white outline-none ring-1 ring-transparent focus:ring-blue-500"
              />
            </label>

            <fieldset>
              <legend className="mb-2 text-sm text-gray-400">Muscle group</legend>
              <div className="grid grid-cols-2 gap-2">
                {MUSCLE_GROUPS.map((group) => (
                  <button
                    key={group}
                    type="button"
                    aria-pressed={creating.group === group}
                    onClick={() => setCreating({ ...creating, group })}
                    className={`min-h-11 rounded-lg px-3 text-base transition ${
                      creating.group === group
                        ? "bg-blue-600 text-white"
                        : "bg-gray-800 text-gray-200 hover:bg-gray-700"
                    }`}
                  >
                    {group}
                  </button>
                ))}
              </div>
            </fieldset>

            <p className="text-sm text-gray-400">Only you will see this exercise.</p>

            {createError ? (
              <p role="alert" className="text-sm text-red-300">
                {createError}
              </p>
            ) : null}

            <button
              type="button"
              onClick={() => void saveCreate()}
              disabled={!creating.group || creating.name.trim().length < 2 || saving}
              className="mt-auto flex min-h-12 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-700 disabled:text-gray-400"
            >
              {saving ? <><Spinner />Saving...</> : "Save exercise"}
            </button>
          </div>
        ) : (
        <div className="flex h-full flex-col pt-[env(safe-area-inset-top)]">
          <div className="flex items-center gap-2 border-b border-gray-800 p-3">
            <h2 id={titleId} className="sr-only">
              Choose an exercise
            </h2>
            <label className="flex min-h-11 flex-1 items-center gap-2 rounded-lg bg-gray-800 px-3 focus-within:ring-1 focus-within:ring-blue-500">
              <Search aria-hidden="true" size={18} className="shrink-0 text-gray-400" />
              <span className="sr-only">Search exercises</span>
              {/* type="text" + inputMode="search": the search keyboard on
                  phones, without the browser's own clear "×" next to our ✕. */}
              <input
                type="text"
                inputMode="search"
                autoFocus
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  // A search field's own Esc only clears the text; one Esc
                  // should close the picker, like any other dialog.
                  if (event.key === "Escape") {
                    event.preventDefault();
                    close();
                    return;
                  }
                  // Enter picks the top result, so "pull" + Enter is enough.
                  const first = groups[0]?.exercises[0];
                  if (event.key === "Enter" && first) {
                    event.preventDefault();
                    choose(first.id);
                  } else if (event.key === "Enter" && canOfferCreate) {
                    // Nothing matches: Enter goes straight to creating it.
                    event.preventDefault();
                    startCreate();
                  }
                }}
                placeholder="Search exercises"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="go"
                className="min-w-0 flex-1 bg-transparent text-base text-white outline-none placeholder:text-gray-500"
              />
            </label>
            <button
              type="button"
              onClick={close}
              aria-label="Close"
              className="flex size-11 shrink-0 items-center justify-center rounded-lg text-gray-300 hover:bg-gray-800"
            >
              <X aria-hidden="true" size={22} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto overscroll-contain px-3 pb-[calc(1rem+env(safe-area-inset-bottom))]">
            {groups.length === 0 ? (
              <p className="px-1 py-6 text-center text-gray-400" role="status">
                No exercises match “{query.trim()}”.
              </p>
            ) : null}
            {groups.length === 0 ? null : (
              groups.map(({ group, exercises }) => (
                <section key={group} aria-label={group} className="mt-4">
                  <h3 className="px-1 pb-1 text-xs font-medium tracking-wide text-gray-400 uppercase">
                    {group}
                  </h3>
                  <ul className="space-y-1">
                    {exercises.map((exercise) => {
                      const isSelected = exercise.id === value;
                      return (
                        <li key={exercise.id}>
                          <button
                            type="button"
                            onClick={() => choose(exercise.id)}
                            aria-current={isSelected ? "true" : undefined}
                            className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-3 text-left text-base transition ${
                              isSelected ? "bg-blue-600/20 text-blue-300" : "hover:bg-gray-800"
                            }`}
                          >
                            <span className="truncate">{exercise.name}</span>
                            {isSelected ? <Check aria-hidden="true" size={18} className="shrink-0" /> : null}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))
            )}
            {canOfferCreate ? (
              <button
                type="button"
                onClick={startCreate}
                className="mt-4 flex min-h-11 w-full items-center gap-2 rounded-lg border border-dashed border-gray-700 px-3 text-left text-base text-blue-300 hover:bg-gray-800"
              >
                <Plus aria-hidden="true" size={18} className="shrink-0" />
                <span className="truncate">Create “{trimmed}”</span>
              </button>
            ) : null}
          </div>
        </div>
        )}
      </dialog>
    </>
  );
}
