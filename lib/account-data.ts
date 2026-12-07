// Data export and account deletion (#38). Every query is scoped to the one
// user id the caller took from the session; nothing here accepts a target
// from the request.
import type { Prisma } from "@prisma/client";

export const DELETE_CONFIRMATION = "DELETE";

type ExportWorkout = {
  date: Date;
  notes: string | null;
  sets: Array<{
    setNumber: number;
    reps: number;
    weight: number | null;
    exercise: { name: string; muscleGroup: string };
  }>;
};

type ExportClient = {
  workout: {
    findMany(args: Prisma.WorkoutFindManyArgs): PromiseLike<unknown>;
  };
};

type DeletionClient = {
  $transaction<T>(callback: (transaction: Prisma.TransactionClient) => Promise<T>): Promise<T>;
};

const HEADER = ["date", "notes", "exercise", "muscle_group", "set_number", "reps", "weight_kg"];

// Spreadsheets run cells that start with = + - @ as formulas, so free text
// gets a leading apostrophe. Quote anything that would break a CSV row.
export function csvCell(value: string | number): string {
  let text = String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function buildWorkoutsCsv(workouts: ExportWorkout[]): string {
  const rows: Array<Array<string | number>> = [HEADER];
  for (const workout of workouts) {
    const date = workout.date.toISOString().slice(0, 10);
    const notes = workout.notes ?? "";
    if (workout.sets.length === 0) rows.push([date, notes, "", "", "", "", ""]);
    for (const set of workout.sets) {
      rows.push([
        date,
        notes,
        set.exercise.name,
        set.exercise.muscleGroup,
        set.setNumber,
        set.reps,
        set.weight ?? "bodyweight",
      ]);
    }
  }
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

export async function listUserExportWorkouts(client: ExportClient, userId: string) {
  return (await client.workout.findMany({
    where: { userId },
    orderBy: { date: "asc" },
    include: {
      sets: {
        include: { exercise: true },
        orderBy: [{ exerciseOrder: { sort: "asc", nulls: "last" } }, { setNumber: "asc" }],
      },
    },
  })) as ExportWorkout[];
}

// Removes the user and everything that belongs to them, all or nothing. Workout foreign keys don't cascade,
// so children go first. Private exercises are the user's; shared ones stay.
export async function deleteUserAccount(client: DeletionClient, userId: string) {
  if (!userId) throw new Error("A user id is required.");
  return client.$transaction(async (transaction) => {
    const sets = await transaction.workoutSet.deleteMany({ where: { workout: { userId } } });
    const workouts = await transaction.workout.deleteMany({ where: { userId } });
    // Private exercises; their sets went with the workouts above.
    await transaction.exercise.deleteMany({ where: { ownerId: userId } });
    await transaction.session.deleteMany({ where: { userId } });
    await transaction.account.deleteMany({ where: { userId } });
    await transaction.user.delete({ where: { id: userId } });
    return { workouts: workouts.count, sets: sets.count };
  });
}
