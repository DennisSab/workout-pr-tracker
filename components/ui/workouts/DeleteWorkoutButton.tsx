"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import Spinner from "@/components/ui/Spinner";

type DeleteWorkoutButtonProps = {
  workoutId: string;
};

export default function DeleteWorkoutButton({
  workoutId,
}: DeleteWorkoutButtonProps) {
  const router = useRouter();
  const [isRefreshing, startTransition] = useTransition();
  const [isDeleting, setIsDeleting] = useState(false);
  const deleting = useRef(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDelete() {
    if (deleting.current) return;

    const confirmed = window.confirm(
      "Delete this workout? This action cannot be undone."
    );

    if (!confirmed) {
      return;
    }

    deleting.current = true;
    setIsDeleting(true);
    setError(null);

    const response = await fetch(`/api/workouts/${workoutId}`, {
      method: "DELETE",
    }).catch(() => null);

    if (!response?.ok) {
      setError("Unable to delete workout.");
      deleting.current = false;
      setIsDeleting(false);
      return;
    }

    startTransition(() => router.refresh());
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={handleDelete}
        disabled={isDeleting || isRefreshing}
        className="flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-medium text-red-400 transition hover:bg-red-500/10 disabled:cursor-not-allowed disabled:text-gray-500"
      >
        {isDeleting || isRefreshing ? <><Spinner />Deleting...</> : "Delete"}
      </button>

      {error ? <p className="text-xs text-red-300">{error}</p> : null}
    </div>
  );
}
