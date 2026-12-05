import prisma from "@/lib/prisma";
import { POLICIES, rateLimit, userSubject } from "@/lib/rate-limit";
import { parseWorkoutPayload } from "@/lib/workout-validation";
import {
  deleteWorkout as deleteWorkoutRecord,
  InvalidExerciseReferencesError,
  updateWorkout,
  WorkoutNotFoundError,
} from "@/lib/workout-write";
import { getAuthenticatedUserId } from "@/lib/auth-user";
import { NextResponse } from "next/server";
import { findUserWorkout } from "@/lib/workout-read";
import {
  readJsonBody,
  unauthorizedResponse,
  workoutNotFoundResponse,
} from "@/lib/api-responses";
import { rejectCrossOriginRequest } from "@/lib/request-origin";

type WorkoutRouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(
  _req: Request,
  context: WorkoutRouteContext
) {
  const userId = await getAuthenticatedUserId();
  if (!userId) {
    return unauthorizedResponse();
  }

  const limited = await rateLimit(prisma, POLICIES.read, userSubject(userId));
  if (limited) {
    return limited;
  }
  const { id } = await context.params;

  const workout = await findUserWorkout(prisma, userId, id);

  if (!workout) {
    return workoutNotFoundResponse();
  }

  return NextResponse.json(workout);
}

export async function PUT(
  req: Request,
  context: WorkoutRouteContext
) {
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
  const { id } = await context.params;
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

  try {
    await updateWorkout(prisma, userId, id, parsedWorkout.data);
  } catch (error) {
    if (error instanceof InvalidExerciseReferencesError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (error instanceof WorkoutNotFoundError) {
      return workoutNotFoundResponse(error.message);
    }
    throw error;
  }

  return NextResponse.json({ success: true, workoutId: id });
}

export async function DELETE(
  req: Request,
  context: WorkoutRouteContext
) {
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
  const { id } = await context.params;

  try {
    await deleteWorkoutRecord(prisma, userId, id);
  } catch (error) {
    if (error instanceof WorkoutNotFoundError) {
      return workoutNotFoundResponse(error.message);
    }
    throw error;
  }

  return NextResponse.json({ success: true });
}
