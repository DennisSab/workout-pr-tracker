"use client";

import { useState } from "react";
import { deviceStorage, removeAllDrafts } from "@/lib/workout-draft";

const CONFIRMATION = "DELETE";

export default function DeleteAccountForm() {
  const [value, setValue] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (value !== CONFIRMATION || pending) return;
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/account", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ confirm: value }),
      });
      if (!response.ok) throw new Error();
      // Unsaved workout drafts on this phone belong to the deleted account too.
      removeAllDrafts(deviceStorage());
      // A full load, so nothing cached from the deleted account stays around.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/login");
    } catch {
      setError("Your account was not deleted. Please try again.");
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 space-y-3">
      <label className="block text-sm text-gray-300">
        Type <span className="font-semibold text-white">{CONFIRMATION}</span> to confirm
        <input
          value={value}
          onChange={(event) => setValue(event.target.value)}
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          className="mt-2 block min-h-11 w-full rounded-lg bg-gray-700 px-3 text-base text-white outline-none ring-1 ring-transparent focus:ring-red-500"
        />
      </label>
      {error ? <p role="alert" className="text-sm text-red-300">{error}</p> : null}
      <button
        type="submit"
        disabled={value !== CONFIRMATION || pending}
        className="min-h-11 w-full rounded-lg bg-red-600 px-4 font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-gray-700 disabled:text-gray-400"
      >
        {pending ? "Deleting..." : "Delete my account"}
      </button>
    </form>
  );
}
