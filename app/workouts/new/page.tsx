import Navbar from "@/components/ui/Navbar";
import WorkoutForm from "@/components/ui/workouts/WorkoutForm";
import prisma from "@/lib/prisma";
import { requirePageUserId } from "@/lib/auth-user";
import { listUserProgressWorkouts } from "@/lib/workout-read";
import { buildLastPerformances } from "@/lib/last-performance";
import { workoutDateFormatter } from "@/lib/formatters";

export const dynamic = "force-dynamic";
export const revalidate = 0;

async function getExercises() {
  return prisma.exercise.findMany({
    orderBy: {
      name: "asc",
    },
  });
}

export default async function NewWorkoutPage() {
  const userId = await requirePageUserId();
  const [exercises, history] = await Promise.all([
    getExercises(),
    listUserProgressWorkouts(prisma, userId),
  ]);
  const lastPerformances = buildLastPerformances(history, (date) => workoutDateFormatter.format(date));

  return (
    <>
      <Navbar />
      <WorkoutForm
        mode="create"
        exercises={exercises}
        lastPerformances={lastPerformances}
        initialValues={{
          date: "",
          notes: "",
          exercises: [{ exerciseId: "", sets: [{ weight: "", reps: "" }] }],
        }}
        title="Create Workout"
        description="Log a workout with multiple exercises and sets."
        submitLabel="Save Workout"
      />
    </>
  );
}
