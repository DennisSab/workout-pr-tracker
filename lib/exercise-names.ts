// Shared by the server (lib/exercise-catalog.ts) and the picker UI, so both
// agree on the muscle groups and on what counts as the same name (#59).
// Keep this file free of server-only imports.

export const MUSCLE_GROUPS = ["Chest", "Back", "Shoulders", "Biceps", "Triceps", "Legs", "Core", "Other"] as const;
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

/** Case, hyphens and spaces don't make a different exercise. */
export function nameKey(name: string): string {
  return name.toLowerCase().replace(/[\s\-_]+/g, "");
}
