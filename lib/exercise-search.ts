// Search and grouping for the exercise picker (#57). Pure, so it is easy to
// test and to reuse for custom exercises later.

export type SearchableExercise = {
  id: string;
  name: string;
  muscleGroup?: string;
  /** Shown in the "My exercises" group, before the shared catalog. */
  custom?: boolean;
};

export type ExerciseGroup<T extends SearchableExercise> = {
  group: string;
  exercises: T[];
};

// The user's own exercises first, then muscle groups in the order people
// usually think of them; anything else (or missing) after, alphabetically.
export const MY_EXERCISES = "My exercises";
const GROUP_ORDER = [MY_EXERCISES, "Chest", "Back", "Shoulders", "Biceps", "Triceps", "Legs", "Core"];
const OTHER = "Other";

/** Lowercase, hyphens/underscores as spaces, single spaces, trimmed. */
export function normalize(text: string): string {
  return text.toLowerCase().replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
}

/**
 * Whether a name matches a query. Spaces are ignored inside each word, so
 * "pullup", "pull up" and "Pull-Up" all match "Pull-Up", and every query
 * word must appear somewhere in the name ("press bench" finds Bench Press).
 */
export function matches(name: string, query: string): boolean {
  const compactName = normalize(name).replace(/ /g, "");
  const words = normalize(query).split(" ").filter(Boolean);
  return words.every((word) => compactName.includes(word));
}

function groupRank(group: string): number {
  const index = GROUP_ORDER.indexOf(group);
  return index === -1 ? GROUP_ORDER.length : index;
}

/**
 * Exercises matching the query, grouped by muscle group. Within a group,
 * names that start with the query come first, then alphabetical. An empty
 * query returns everything. Empty groups are left out.
 */
export function searchExercises<T extends SearchableExercise>(
  exercises: T[],
  query: string
): ExerciseGroup<T>[] {
  const firstWord = normalize(query).split(" ")[0] ?? "";
  const startsWithQuery = (name: string) =>
    firstWord !== "" && normalize(name).replace(/ /g, "").startsWith(firstWord);

  const groups = new Map<string, T[]>();
  for (const exercise of exercises) {
    if (!matches(exercise.name, query)) continue;
    const group = exercise.custom ? MY_EXERCISES : exercise.muscleGroup?.trim() || OTHER;
    groups.set(group, [...(groups.get(group) ?? []), exercise]);
  }

  return [...groups.entries()]
    .sort(([a], [b]) => groupRank(a) - groupRank(b) || a.localeCompare(b))
    .map(([group, list]) => ({
      group,
      exercises: list.sort(
        (a, b) =>
          Number(startsWithQuery(b.name)) - Number(startsWithQuery(a.name)) ||
          a.name.localeCompare(b.name)
      ),
    }));
}
