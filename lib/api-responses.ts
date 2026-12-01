export function unauthorizedResponse() {
  return Response.json({ error: "Unauthorized." }, { status: 401 });
}

export function workoutNotFoundResponse(message = "Workout not found.") {
  return Response.json({ error: message }, { status: 404 });
}

export type JsonBodyResult =
  | { success: true; data: Record<string, unknown> }
  | { success: false; response: Response };

// Every JSON write route expects an object body. A malformed body (or `null`,
// an array, a number...) is the client's mistake, so answer 400 instead of
// letting req.json() or a property access throw a 500.
export async function readJsonBody(req: Request): Promise<JsonBodyResult> {
  let data: unknown;
  try {
    data = await req.json();
  } catch {
    return {
      success: false,
      response: Response.json({ error: "Invalid JSON body." }, { status: 400 }),
    };
  }

  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    return {
      success: false,
      response: Response.json(
        { error: "Request body must be a JSON object." },
        { status: 400 }
      ),
    };
  }

  return { success: true, data: data as Record<string, unknown> };
}
