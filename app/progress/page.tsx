import { buildProgressStats } from "@/lib/workout-progress";
import { buildExerciseTrend, type TrendSet } from "@/lib/exercise-trend";
import Navbar from "@/components/ui/Navbar";
import prisma from "@/lib/prisma";
import ExerciseCard from "@/components/ui/progress/ExerciseCard";
import { requirePageUserId } from "@/lib/auth-user";
import { listUserProgressWorkouts } from "@/lib/workout-read";

export const dynamic = "force-dynamic";
export const revalidate = 0;

async function getWorkouts(userId: string) {
  return listUserProgressWorkouts(prisma, userId);
}

export default async function ProgressPage() {
  const userId = await requirePageUserId();
  const workouts = await getWorkouts(userId);
  const exerciseStats = buildProgressStats(workouts);

  const setsByExercise = new Map<string, TrendSet[]>();
  for (const workout of workouts) {
    for (const set of workout.sets) {
      const sets = setsByExercise.get(set.exercise.id) ?? [];
      sets.push({ workoutId: workout.id, date: workout.date, reps: set.reps, weight: set.weight });
      setsByExercise.set(set.exercise.id, sets);
    }
  }

  return (
    <>
      <Navbar />

      <main className="min-h-screen bg-gray-900 px-4 py-6 text-white sm:p-6">
        <div className="mx-auto max-w-5xl">
          <div className="mb-8">
            <h1 className="text-2xl font-bold sm:text-3xl">Progress</h1>

            <p className="mt-2 text-gray-400">
              Your exercise performance and training history.
            </p>
          </div>

          {exerciseStats.length === 0 ? (
            <div className="rounded-xl bg-gray-800 p-4 text-gray-400 sm:p-6">
              No workout data yet.
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {exerciseStats.map((exercise) => (
                <ExerciseCard
                  key={exercise.exerciseId}
                  exerciseId={exercise.exerciseId}
                  exerciseName={exercise.exerciseName}
                  personalRecord={exercise.personalRecord}
                  totalVolume={exercise.totalVolume}
                  totalSets={exercise.totalSets}
                  totalSessions={exercise.totalSessions}
                  lastTrained={exercise.lastTrained}
                  lastWorkout={exercise.lastWorkout}
                  previousWorkout={exercise.previousWorkout}
                  trend={buildExerciseTrend(setsByExercise.get(exercise.exerciseId) ?? [])}
                />
              ))}
            </div>
          )}
        </div>
      </main>
    </>
  );
}
