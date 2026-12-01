import Navbar from "@/components/ui/Navbar";
import WorkoutHistoryCard from "@/components/ui/workouts/WorkoutHistoryCard";
import prisma from "@/lib/prisma";
import { buildWorkoutHistory } from "@/lib/workout-history";
import Link from "next/link";
import { requirePageUserId } from "@/lib/auth-user";
import { listUserWorkouts } from "@/lib/workout-read";

export const dynamic = "force-dynamic";
export const revalidate = 0;

async function getWorkoutHistory(userId: string) {
  const workouts = await listUserWorkouts(prisma, userId);

  return buildWorkoutHistory(workouts);
}

export default async function WorkoutsPage() {
  const userId = await requirePageUserId();
  const workouts = await getWorkoutHistory(userId);

  return (
    <>
      <Navbar />
      <main className="min-h-screen bg-gray-900 px-4 py-6 text-white sm:p-6">
        <h1 className="mb-6 text-2xl font-bold sm:text-3xl">Workout History</h1>

        <Link
          href="/workouts/new"
          className="mb-4 inline-flex min-h-11 items-center rounded-lg bg-blue-600 px-4 font-medium text-white transition hover:bg-blue-700"
        >
          Create Workout
        </Link>

        {workouts.length === 0 ? (
          <div className="rounded-2xl bg-gray-800 p-6 text-gray-400">
            No workouts logged yet.
          </div>
        ) : (
          <div className="space-y-6">
            {workouts.map((workout) => (
              <WorkoutHistoryCard key={workout.id} workout={workout} />
            ))}
          </div>
        )}
      </main>
    </>
  );
}
