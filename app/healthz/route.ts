// Liveness probe for containers and Kubernetes (#54). Deliberately touches no
// database or auth: it answers "is this process serving HTTP", so a database
// outage doesn't make the orchestrator restart healthy pods.
export const dynamic = "force-dynamic";

export function GET() {
  return Response.json(
    { status: "ok" },
    { headers: { "cache-control": "no-store" } }
  );
}
