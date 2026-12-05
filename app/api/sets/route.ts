import prisma from "@/lib/prisma";
import { POLICIES, rateLimit, userSubject } from "@/lib/rate-limit";
import { NextResponse } from "next/server";
import { parseSetValues } from "@/lib/workout-validation";
import { getAuthenticatedUserId } from "@/lib/auth-user";
import {
  createWorkoutSet,
  InvalidExerciseReferencesError,
  WorkoutNotFoundError,
} from "@/lib/workout-write";
import {
  readJsonBody,
  unauthorizedResponse,
  workoutNotFoundResponse,
} from "@/lib/api-responses";
import { rejectCrossOriginRequest } from "@/lib/request-origin";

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
  const { workoutId, exerciseId, setNumber } = body.data;
  const values = parseSetValues(body.data);
  if (!values || typeof workoutId !== "string" || !workoutId.trim() ||
      typeof exerciseId !== "string" || !exerciseId.trim() ||
      typeof setNumber !== "number" || !Number.isSafeInteger(setNumber) || setNumber < 1) {
    return NextResponse.json({ error: "A workout, exercise, positive set number and reps, and a positive weight or explicit null for bodyweight are required." }, { status: 400 });
  }

  try {
    const set = await createWorkoutSet(prisma, userId, {
      workoutId,
      exerciseId,
      setNumber,
      ...values,
    });

    return NextResponse.json(set);
  } catch (error) {
    if (error instanceof WorkoutNotFoundError) {
      return workoutNotFoundResponse(error.message);
    }
    if (error instanceof InvalidExerciseReferencesError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    throw error;
  }
}
