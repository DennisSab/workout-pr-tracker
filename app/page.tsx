import Link from "next/link";
import Navbar from "@/components/ui/Navbar";
import WorkoutCalendar from "@/components/ui/WorkoutCalendar";
import prisma from "@/lib/prisma";
import { getWorkoutCalendarRange } from "@/lib/workout-calendar";
import { requirePageUserId } from "@/lib/auth-user";
import { listUserWorkoutDates } from "@/lib/workout-read";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function Home() {
  const userId = await requirePageUserId();
  const today = new Date();
  const { start, endExclusive } = getWorkoutCalendarRange(today);
  const workouts = await listUserWorkoutDates(
    prisma,
    userId,
    start,
    endExclusive
  );

  return (
    <>
      <Navbar />
      <main className="min-h-screen bg-gray-950 px-4 py-6 text-white sm:px-5 sm:py-8">
        <section className="mx-auto flex max-w-md flex-col gap-8">
          <div className="sm:mt-8">
            <p className="text-sm text-gray-400">Welcome back</p>
            <h1 className="mt-2 text-3xl font-bold leading-tight sm:text-4xl">
              Workout PR Tracker
            </h1>
            <p className="mt-3 text-gray-400">
              Track your workouts, sets, and personal records.
            </p>
          </div>

          <div className="rounded-2xl bg-gray-900 p-5 shadow-lg">
            <h2 className="text-xl font-semibold">Quick Actions</h2>

            <div className="mt-5 flex flex-col gap-3">
              <Link
                href="/workouts/new"
                className="block rounded-lg bg-blue-600 px-4 py-3 text-center font-medium text-white transition hover:bg-blue-700"
              >
                Start New Workout
              </Link>

              <Link
                href="/workouts"
                className="block rounded-lg bg-blue-600 px-4 py-3 text-center font-medium text-white transition hover:bg-blue-700"
              >
                Workout History
              </Link>

              <Link
                href="/progress"
                className="block rounded-lg bg-blue-600 px-4 py-3 text-center font-medium text-white transition hover:bg-blue-700"
              >
                View Progress
              </Link>
            </div>
          </div>

          <WorkoutCalendar dates={workouts.map((workout) => workout.date)} today={today} />

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-gray-900 p-4">
              <p className="text-sm text-gray-400">Focus</p>
              <p className="mt-1 text-xl font-semibold">Progressive Overload</p>
            </div>

            <div className="rounded-2xl bg-gray-900 p-4">
              <p className="text-sm text-gray-400">Goal</p>
              <p className="mt-1 text-xl font-semibold">New PRs</p>
            </div>
          </div>
        </section>
      </main>
    </>
  );
}
