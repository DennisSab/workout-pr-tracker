// Which exercises a user may see and use, and creating private ones (#59).
//
// The shared catalog has ownerId = null and is managed through migrations.
// A user's own exercises have ownerId = their id and are visible to nobody
// else. Every read and write of exercises goes through the visibility rule
// below, so another account's private exercise can't be listed, logged or
// opened.
import type { Prisma, PrismaClient } from "@prisma/client";

import { MUSCLE_GROUPS, nameKey, type MuscleGroup } from "@/lib/exercise-names";

export { MUSCLE_GROUPS, nameKey, type MuscleGroup };

export const MAX_CUSTOM_EXERCISES = 100;
const NAME_MIN = 2;
const NAME_MAX = 60;

/** Shared catalog plus the user's own exercises. */
export function visibleTo(userId: string): Prisma.ExerciseWhereInput {
  return { OR: [{ ownerId: null }, { ownerId: userId }] };
}

export type ExerciseOption = {
  id: string;
  name: string;
  muscleGroup: string;
  custom: boolean;
};

type ReadClient = Pick<PrismaClient, "exercise">;

export async function listExerciseOptions(client: ReadClient, userId: string): Promise<ExerciseOption[]> {
  const rows = await client.exercise.findMany({
    where: visibleTo(userId),
    select: { id: true, name: true, muscleGroup: true, ownerId: true },
    orderBy: { name: "asc" },
  });
  return rows.map(({ ownerId, ...row }) => ({ ...row, custom: ownerId !== null }));
}

export type CustomExerciseInput = { name: string; muscleGroup: MuscleGroup };

export function parseCustomExercise(
  input: Record<string, unknown>
): { success: true; data: CustomExerciseInput } | { success: false; error: string } {
  const rawName = typeof input.name === "string" ? input.name : "";
  // Collapse whitespace and drop control characters.
  const name = rawName.replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim();
  if (name.length < NAME_MIN || name.length > NAME_MAX) {
    return { success: false, error: `Name must be ${NAME_MIN}–${NAME_MAX} characters.` };
  }
  const muscleGroup = MUSCLE_GROUPS.find((group) => group === input.muscleGroup);
  if (!muscleGroup) {
    return { success: false, error: `Muscle group must be one of: ${MUSCLE_GROUPS.join(", ")}.` };
  }
  return { success: true, data: { name, muscleGroup } };
}

export class DuplicateExerciseError extends Error {
  readonly existing: ExerciseOption;

  constructor(existing: ExerciseOption) {
    super(`"${existing.name}" already exists.`);
    this.name = "DuplicateExerciseError";
    this.existing = existing;
  }
}

export class CustomExerciseLimitError extends Error {
  constructor() {
    super(`You can have up to ${MAX_CUSTOM_EXERCISES} of your own exercises.`);
    this.name = "CustomExerciseLimitError";
  }
}

type WriteClient = {
  $transaction<T>(callback: (transaction: Prisma.TransactionClient) => Promise<T>): Promise<T>;
};

/**
 * Creates a private exercise for userId. If the name matches one the user can
 * already see (shared or their own), throws DuplicateExerciseError with it so
 * the caller can use that one instead.
 */
export async function createCustomExercise(
  client: WriteClient,
  userId: string,
  input: CustomExerciseInput
): Promise<ExerciseOption> {
  if (!userId) throw new Error("A user id is required.");
  return client.$transaction(async (transaction) => {
    const visible = await transaction.exercise.findMany({
      where: visibleTo(userId),
      select: { id: true, name: true, muscleGroup: true, ownerId: true },
    });
    const key = nameKey(input.name);
    const match = visible.find((exercise) => nameKey(exercise.name) === key);
    if (match) {
      const { ownerId, ...rest } = match;
      throw new DuplicateExerciseError({ ...rest, custom: ownerId !== null });
    }
    if (visible.filter((exercise) => exercise.ownerId === userId).length >= MAX_CUSTOM_EXERCISES) {
      throw new CustomExerciseLimitError();
    }

    const created = await transaction.exercise.create({
      data: { name: input.name, muscleGroup: input.muscleGroup, ownerId: userId },
      select: { id: true, name: true, muscleGroup: true },
    });
    return { ...created, custom: true };
  });
}
