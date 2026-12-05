import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import test from "node:test";

const { parseLimit, ratePolicies, ipSubject, rateLimit, consume } = await import("../lib/rate-limit.ts");

test("parseLimit reads limit/seconds and rejects nonsense", () => {
  assert.deepEqual(parseLimit("30/600"), { limit: 30, windowSeconds: 600 });
  assert.deepEqual(parseLimit(" 5 / 60 "), { limit: 5, windowSeconds: 60 });
  for (const bad of [undefined, "", "30", "0/60", "5/0", "-1/60", "5/90000", "a/b"]) assert.equal(parseLimit(bad), null, String(bad));
});

test("policies have defaults and env overrides, falling back on bad values", () => {
  const defaults = ratePolicies({});
  assert.deepEqual(
    Object.fromEntries(Object.entries(defaults).map(([k, v]) => [k, `${v.limit}/${v.windowSeconds}`])),
    { write: "30/600", read: "120/60", export: "10/3600", auth: "30/600" }
  );
  const warn = console.warn; let warned = 0; console.warn = () => { warned += 1; };
  try {
    const custom = ratePolicies({ RATE_LIMIT_WRITE: "5/60", RATE_LIMIT_AUTH: "oops" });
    assert.equal(custom.write.limit, 5);
    assert.equal(custom.auth.limit, 30);
    assert.equal(warned, 1);
  } finally { console.warn = warn; }
});

test("ipSubject prefers x-real-ip, hashes it, and never contains the raw IP", () => {
  const a = ipSubject(new Headers({ "x-real-ip": "203.0.113.7", "x-forwarded-for": "198.51.100.1" }));
  const b = ipSubject(new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }));
  assert.equal(a, b);
  assert.match(a, /^ip:[0-9a-f]{32}$/);
  assert.ok(!a.includes("203.0.113.7"));
  assert.notEqual(a, ipSubject(new Headers({ "x-real-ip": "203.0.113.8" })));
});

const policy = { name: "write", limit: 2, windowSeconds: 600 };
const fakeClient = (count, resetIn = 42.3, calls = []) => ({
  $queryRaw: async (strings, ...values) => (calls.push(["query", values]), [{ count, resetIn }]),
  $executeRaw: async () => (calls.push(["prune"]), 1),
});

test("consume keys the counter by policy and subject", async () => {
  const calls = [];
  const result = await consume(fakeClient(1, 10, calls), policy, "user:u1");
  assert.deepEqual(result, { allowed: true, count: 1, retryAfterSeconds: 10 });
  assert.equal(calls[0][1][0], "write:user:u1");
});

test("under the limit passes; over it returns 429 with Retry-After", async () => {
  assert.equal(await rateLimit(fakeClient(2), policy, "user:u1", () => 0.5), null);
  const blocked = await rateLimit(fakeClient(3, 42.3), policy, "user:u1", () => 0.5);
  assert.equal(blocked.status, 429);
  assert.equal(blocked.headers.get("Retry-After"), "43");
  assert.deepEqual(await blocked.json(), { error: "Too many requests. Try again in 43 seconds." });
});

test("old counters are pruned occasionally, not on every request", async () => {
  const rare = []; await rateLimit(fakeClient(1, 5, rare), policy, "s", () => 0.5);
  assert.ok(!rare.some(([kind]) => kind === "prune"));
  const sometimes = []; await rateLimit(fakeClient(1, 5, sometimes), policy, "s", () => 0.001);
  assert.ok(sometimes.some(([kind]) => kind === "prune"));
});

test("if the counter fails, the request is allowed", async () => {
  const error = console.error; console.error = () => {};
  try {
    const broken = { $queryRaw: async () => { throw new Error("db down"); }, $executeRaw: async () => 0 };
    assert.equal(await rateLimit(broken, policy, "s"), null);
  } finally { console.error = error; }
});

async function routeFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  return (await Promise.all(entries.map((e) => {
    const p = `${dir}/${e.name}`;
    return e.isDirectory() ? routeFiles(p) : e.name === "route.ts" ? [p] : [];
  }))).flat();
}

test("every API handler is rate limited, after its auth check", async () => {
  const root = new URL("../app/api", import.meta.url).pathname;
  for (const file of await routeFiles(root)) {
    const source = await readFile(file, "utf8");
    const handlers = source.split(/(?=export async function )/).filter((part) => part.startsWith("export async function"));
    assert.ok(handlers.length > 0, `${file} exports no handlers`);
    for (const handler of handlers) {
      const name = handler.match(/export async function (\w+)/)[1];
      const limitAt = handler.indexOf("await rateLimit(prisma, POLICIES.");
      assert.ok(limitAt > 0, `${file.slice(root.length)} ${name} is not rate limited`);
      const authAt = handler.indexOf("getAuthenticatedUserId()");
      if (authAt >= 0) assert.ok(authAt < limitAt, `${file.slice(root.length)} ${name} limits before auth`);
    }
  }
});
