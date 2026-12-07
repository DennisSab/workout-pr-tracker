import prisma from "@/lib/prisma";
import { POLICIES, rateLimit, userSubject } from "@/lib/rate-limit";
import { NextResponse } from "next/server";
import { getAuthenticatedUserId } from "@/lib/auth-user";
import { readJsonBody, unauthorizedResponse } from "@/lib/api-responses";
import { rejectCrossOriginRequest } from "@/lib/request-origin";
import {
  createCustomExercise,
  CustomExerciseLimitError,
  DuplicateExerciseError,
  listExerciseOptions,
  parseCustomExercise,
} from "@/lib/exercise-catalog";

// The shared catalog is managed through migrations and can't be changed over
// HTTP. Users see it plus their own private exercises (#59), and POST can only
// create a private exercise for the signed-in user. There is no PUT/DELETE.
export async function GET() {
  const userId = await getAuthenticatedUserId();
  if (!userId) {
    return unauthorizedResponse();
  }

  const limited = await rateLimit(prisma, POLICIES.read, userSubject(userId));
  if (limited) {
    return limited;
  }

  return NextResponse.json(await listExerciseOptions(prisma, userId));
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
  const parsed = parseCustomExercise(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  try {
    const exercise = await createCustomExercise(prisma, userId, parsed.data);
    return NextResponse.json({ exercise }, { status: 201 });
  } catch (error) {
    if (error instanceof DuplicateExerciseError) {
      // Not an error for the user: the picker selects the existing one.
      return NextResponse.json({ error: error.message, exercise: error.existing }, { status: 409 });
    }
    if (error instanceof CustomExerciseLimitError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if ((error as { code?: string }).code === "P2002") {
      // Two requests raced past the duplicate check; the unique index won.
      return NextResponse.json({ error: "That exercise already exists. Search for it." }, { status: 409 });
    }
    throw error;
  }
}
