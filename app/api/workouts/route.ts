import prisma from "@/lib/prisma";
import { POLICIES, rateLimit, userSubject } from "@/lib/rate-limit";
import { parseWorkoutPayload } from "@/lib/workout-validation";
import {
  createWorkout,
  InvalidExerciseReferencesError,
} from "@/lib/workout-write";
import { getAuthenticatedUserId } from "@/lib/auth-user";
import { NextResponse } from "next/server";
import { listUserWorkouts } from "@/lib/workout-read";
import { readJsonBody, unauthorizedResponse } from "@/lib/api-responses";
import { rejectCrossOriginRequest } from "@/lib/request-origin";

// ✅ GET ALL WORKOUTS
export async function GET() {
  const userId = await getAuthenticatedUserId();
  if (!userId) {
    return unauthorizedResponse();
  }

  const limited = await rateLimit(prisma, POLICIES.read, userSubject(userId));
  if (limited) {
    return limited;
  }

  const workouts = await listUserWorkouts(prisma, userId);

  return NextResponse.json(workouts);
}

export async function POST(req: Request) {
  const crossOrigin = rejectCrossOriginRequest(req);
  if (crossOrigin) {
    return crossOrigin;
  }

  const userId = await getAuthenticatedUserId();
  if (!userId) {
    return unauthorizedResponse();
  }

  const limited = await rateLimit(prisma, POLICIES.write, userSubject(userId));
  if (limited) {
    return limited;
  }

  const body = await readJsonBody(req);
  if (!body.success) {
    return body.response;
  }
  const parsedWorkout = parseWorkoutPayload(body.data);

  if (!parsedWorkout.success) {
    return NextResponse.json(
      { error: parsedWorkout.error },
      { status: parsedWorkout.status }
    );
  }

  let workout;
  try {
    workout = await createWorkout(prisma, userId, parsedWorkout.data);
  } catch (error) {
    if (error instanceof InvalidExerciseReferencesError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    throw error;
  }

  return NextResponse.json({ success: true, workoutId: workout.id });
}
