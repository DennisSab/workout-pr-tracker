import prisma from "@/lib/prisma";
import { POLICIES, rateLimit, userSubject } from "@/lib/rate-limit";
import { getAuthenticatedUserId } from "@/lib/auth-user";
import { unauthorizedResponse } from "@/lib/api-responses";
import { buildWorkoutsCsv, listUserExportWorkouts } from "@/lib/account-data";

export const dynamic = "force-dynamic";

export async function GET() {
  const userId = await getAuthenticatedUserId();
  if (!userId) {
    return unauthorizedResponse();
  }

  const limited = await rateLimit(prisma, POLICIES.export, userSubject(userId));
  if (limited) {
    return limited;
  }

  const csv = buildWorkoutsCsv(await listUserExportWorkouts(prisma, userId));
  const day = new Date().toISOString().slice(0, 10);

  // The BOM makes Excel read the file as UTF-8 (Greek notes survive).
  return new Response(`﻿${csv}`, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="workoutpr-${day}.csv"`,
      "cache-control": "private, no-store",
    },
  });
}
