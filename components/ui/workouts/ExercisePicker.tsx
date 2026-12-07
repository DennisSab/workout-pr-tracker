"use client";

import { useId, useRef, useState } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { searchExercises } from "@/lib/exercise-search";
import type { ExerciseOption } from "@/lib/workout-types";

type ExercisePickerProps = {
  label: string;
  value: string;
  options: ExerciseOption[];
  onChange: (exerciseId: string) => void;
};

/**
 * Replaces the native <select> (a long wheel on iPhone) with a full-screen
 * panel: a search field and the exercises grouped by muscle group (#57).
 * Uses the native <dialog>, which handles focus, Esc and the backdrop.
 */
export default function ExercisePicker({ label, value, options, onChange }: ExercisePickerProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const titleId = useId();
  const selected = options.find((option) => option.id === value);
  const groups = searchExercises(options, query);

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
        onClose={() => setQuery("")}
        className="m-0 h-dvh max-h-dvh w-full max-w-full bg-gray-950 p-0 text-white backdrop:bg-black/70 md:m-auto md:h-[80vh] md:max-w-lg md:rounded-2xl md:border md:border-gray-800"
      >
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
            ) : (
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
          </div>
        </div>
      </dialog>
    </>
  );
}
