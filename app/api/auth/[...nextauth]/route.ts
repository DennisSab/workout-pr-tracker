import type { NextRequest } from "next/server";
import { handlers } from "@/auth";
import prisma from "@/lib/prisma";
import { POLICIES, ipSubject, rateLimit } from "@/lib/rate-limit";

// Sign-in, the OAuth callback and the other Auth.js endpoints, limited per
// client IP since there is no user yet.
export async function GET(req: NextRequest) {
  const limited = await rateLimit(prisma, POLICIES.auth, ipSubject(req.headers));
  return limited ?? handlers.GET(req);
}

export async function POST(req: NextRequest) {
  const limited = await rateLimit(prisma, POLICIES.auth, ipSubject(req.headers));
  return limited ?? handlers.POST(req);
}
