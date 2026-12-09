import Navbar from "@/components/ui/Navbar";
import WorkoutForm from "@/components/ui/workouts/WorkoutForm";
import prisma from "@/lib/prisma";
import { requirePageUserId } from "@/lib/auth-user";
import { listUserProgressWorkouts } from "@/lib/workout-read";
import { listExerciseOptions } from "@/lib/exercise-catalog";
import { buildLastPerformances } from "@/lib/last-performance";
import { buildRecentWorkouts } from "@/lib/recent-workouts";
import { draftStorageKey } from "@/lib/workout-draft";
import { workoutDateFormatter } from "@/lib/formatters";

export const dynamic = "force-dynamic";
export const revalidate = 0;


export default async function NewWorkoutPage() {
  const userId = await requirePageUserId();
  const [exercises, history] = await Promise.all([
    listExerciseOptions(prisma, userId),
    listUserProgressWorkouts(prisma, userId),
  ]);
  const lastPerformances = buildLastPerformances(history, (date) => workoutDateFormatter.format(date));
  const recentWorkouts = buildRecentWorkouts(history, (date) => workoutDateFormatter.format(date));

  return (
    <>
      <Navbar />
      <WorkoutForm
        mode="create"
        draftKey={draftStorageKey(userId)}
        exercises={exercises}
        lastPerformances={lastPerformances}
        recentWorkouts={recentWorkouts}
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
