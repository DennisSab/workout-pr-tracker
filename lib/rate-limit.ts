// Rate limiting (#4): fixed-window counters in Postgres, so limits hold
// across serverless instances without another service.
import { createHash } from "node:crypto";
import type { PrismaClient } from "@prisma/client";

export type RateLimitPolicy = {
  name: string;
  limit: number;
  windowSeconds: number;
};

type CounterClient = Pick<PrismaClient, "$queryRaw" | "$executeRaw">;

/** Parses "<limit>/<seconds>", e.g. "30/600". Returns null if invalid. */
export function parseLimit(value: string | undefined): { limit: number; windowSeconds: number } | null {
  const match = value?.trim().match(/^(\d+)\s*\/\s*(\d+)$/);
  if (!match) return null;
  const limit = Number(match[1]);
  const windowSeconds = Number(match[2]);
  if (limit < 1 || windowSeconds < 1 || windowSeconds > 86400) return null;
  return { limit, windowSeconds };
}

function policy(name: string, envVar: string, fallback: string, env: Record<string, string | undefined>): RateLimitPolicy {
  const configured = parseLimit(env[envVar]);
  if (env[envVar] !== undefined && !configured) {
    console.warn(`${envVar} must look like "30/600" (limit/seconds); using ${fallback}.`);
  }
  return { name, ...(configured ?? parseLimit(fallback)!) };
}

/** Limits, each overridable with an env var in "limit/seconds" form. */
export function ratePolicies(env: Record<string, string | undefined> = process.env) {
  return {
    // Saving, editing and deleting workouts or sets, and deleting the account.
    write: policy("write", "RATE_LIMIT_WRITE", "30/600", env),
    // JSON reads of the API (pages read through the server, not these).
    read: policy("read", "RATE_LIMIT_READ", "120/60", env),
    // CSV export reads every workout, so it is the most expensive call.
    export: policy("export", "RATE_LIMIT_EXPORT", "10/3600", env),
    // Sign-in and the OAuth callback, per client IP.
    auth: policy("auth", "RATE_LIMIT_AUTH", "30/600", env),
  };
}

export const POLICIES = ratePolicies();

export const userSubject = (userId: string) => `user:${userId}`;

/**
 * The client's IP as Vercel reports it, hashed so raw addresses are never
 * stored. Vercel overwrites x-real-ip / x-forwarded-for, so clients can't
 * pick their own bucket there.
 */
export function ipSubject(headers: Headers): string {
  const ip =
    headers.get("x-real-ip")?.trim() ||
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown";
  return `ip:${createHash("sha256").update(ip).digest("hex").slice(0, 32)}`;
}

export type RateLimitResult = { allowed: boolean; count: number; retryAfterSeconds: number };

/** One atomic upsert: counts this request and says whether it fits the window. */
export async function consume(
  client: CounterClient,
  { name, limit, windowSeconds }: RateLimitPolicy,
  subject: string
): Promise<RateLimitResult> {
  const key = `${name}:${subject}`;
  const rows = await client.$queryRaw<Array<{ count: number; resetIn: number }>>`
    INSERT INTO "RateLimit" ("key", "windowStart", "count")
    VALUES (
      ${key},
      to_timestamp(floor(extract(epoch FROM now()) / ${windowSeconds}::int) * ${windowSeconds}::int),
      1
    )
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE
        WHEN "RateLimit"."windowStart" = EXCLUDED."windowStart" THEN "RateLimit"."count" + 1
        ELSE 1
      END,
      "windowStart" = EXCLUDED."windowStart"
    RETURNING
      "count",
      extract(epoch FROM ("windowStart" + make_interval(secs => ${windowSeconds}::int) - now()))::float8 AS "resetIn"
  `;
  const { count, resetIn } = rows[0];
  return {
    allowed: count <= limit,
    count,
    retryAfterSeconds: Math.max(1, Math.ceil(resetIn)),
  };
}

export function tooManyRequestsResponse(retryAfterSeconds: number): Response {
  return Response.json(
    { error: `Too many requests. Try again in ${retryAfterSeconds} seconds.` },
    { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } }
  );
}

/** Deletes counters whose window ended a day ago; called occasionally. */
async function prune(client: CounterClient) {
  await client.$executeRaw`DELETE FROM "RateLimit" WHERE "windowStart" < now() - interval '1 day'`;
}

/**
 * Returns a 429 response to send back, or null when the request may proceed.
 * If the counter itself fails, the request is allowed: the limiter must never
 * be the reason the app is down.
 */
export async function rateLimit(
  client: CounterClient,
  policy: RateLimitPolicy,
  subject: string,
  random: () => number = Math.random
): Promise<Response | null> {
  try {
    const result = await consume(client, policy, subject);
    if (random() < 0.01) await prune(client).catch(() => {});
    return result.allowed ? null : tooManyRequestsResponse(result.retryAfterSeconds);
  } catch (error) {
    console.error("Rate limit check failed; allowing the request.", error);
    return null;
  }
}
