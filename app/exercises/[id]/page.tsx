import Navbar from "@/components/ui/Navbar";
import ExerciseCharts from "@/components/ui/charts/ExerciseCharts";
import { buildExerciseTrend } from "@/lib/exercise-trend";
import ExerciseStatsGrid from "@/components/ui/exercise-details/ExerciseStatsGrid";
import WorkoutHistoryList from "@/components/ui/exercise-details/WorkoutHistoryList";
import prisma from "@/lib/prisma";
import {
  buildExerciseStats,
  groupWorkoutHistory,
} from "@/lib/exercise-details";
import { notFound } from "next/navigation";
import { requirePageUserId } from "@/lib/auth-user";
import { findUserExerciseDetails } from "@/lib/workout-read";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type ExercisePageProps = {
  params: Promise<{
    id: string;
  }>;
};

export default async function ExercisePage({
  params,
}: ExercisePageProps) {
  const { id } = await params;
  const userId = await requirePageUserId();

  const exercise = await findUserExerciseDetails(prisma, userId, id);

  if (!exercise) {
    notFound();
  }

  const stats = buildExerciseStats(exercise.sets);
  const workoutHistory = groupWorkoutHistory(exercise.sets);
  const trend = buildExerciseTrend(
    exercise.sets.map((set) => ({
      workoutId: set.workoutId,
      date: set.workout.date,
      reps: set.reps,
      weight: set.weight,
    }))
  );

  return (
    <>
      <Navbar />

      <main className="min-h-screen bg-gray-900 px-4 py-6 text-white sm:p-6">
        <div className="mx-auto max-w-4xl">
          <h1 className="text-2xl font-bold sm:text-3xl">{exercise.name}</h1>

          <p className="mt-2 text-gray-400">
            {exercise.muscleGroup}
          </p>

          <div className="mt-8">
            <ExerciseStatsGrid stats={stats} />
          </div>

          <div className="mt-8">
            <ExerciseCharts trend={trend} />
          </div>

          <div className="mt-8 rounded-2xl border border-gray-700 bg-gray-800 p-5">
            <h2 className="text-xl font-semibold">Workout History</h2>

            <WorkoutHistoryList workouts={workoutHistory} />
          </div>
        </div>
      </main>
    </>
  );
}
