import type { Prisma, PrismaClient } from "@prisma/client";
import { visibleTo } from "@/lib/exercise-catalog";

type WorkoutReadClient = Pick<PrismaClient, "workout" | "exercise">;

// The order exercises were done in, then sets within each exercise.
const setsInWorkoutOrder: Prisma.WorkoutSetOrderByWithRelationInput[] = [
  { exerciseOrder: { sort: "asc", nulls: "last" } },
  { setNumber: "asc" },
];

export function listUserWorkouts(client: WorkoutReadClient, userId: string) {
  return client.workout.findMany({
    where: { userId },
    include: {
      sets: {
        include: { exercise: true },
        orderBy: setsInWorkoutOrder,
      },
    },
    orderBy: { date: "desc" },
  });
}

export function findUserWorkout(
  client: WorkoutReadClient,
  userId: string,
  workoutId: string
) {
  return client.workout.findFirst({
    where: { id: workoutId, userId },
    include: {
      sets: {
        include: { exercise: true },
        orderBy: setsInWorkoutOrder,
      },
    },
  });
}

export function listUserWorkoutDates(
  client: WorkoutReadClient,
  userId: string,
  start: Date,
  endExclusive: Date
) {
  return client.workout.findMany({
    where: { userId, date: { gte: start, lt: endExclusive } },
    select: { date: true },
  });
}

export function listUserProgressWorkouts(
  client: WorkoutReadClient,
  userId: string
) {
  return client.workout.findMany({
    where: { userId },
    include: {
      sets: {
        include: { exercise: true },
        orderBy: setsInWorkoutOrder,
      },
    },
    orderBy: { date: "desc" },
  });
}

export function findUserExerciseDetails(
  client: WorkoutReadClient,
  userId: string,
  exerciseId: string
) {
  return client.exercise.findFirst({
    where: { AND: [{ id: exerciseId }, visibleTo(userId)] },
    include: {
      sets: {
        where: { workout: { userId } },
        include: { workout: true },
        orderBy: [
          { workout: { date: "desc" } },
          { setNumber: "asc" },
        ],
      },
    },
  });
}
