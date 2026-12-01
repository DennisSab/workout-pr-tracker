import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import test from "node:test";

// #5: malformed or non-object JSON bodies must get a 400, never a 500.
const { readJsonBody } = await import("../lib/api-responses.ts");

function request(body) {
  return new Request("http://localhost/api/workouts", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
  });
}

async function expect400(body, message) {
  const result = await readJsonBody(request(body));
  assert.equal(result.success, false);
  assert.equal(result.response.status, 400);
  assert.deepEqual(await result.response.json(), { error: message });
}

test("malformed and empty JSON return 400 Invalid JSON body", async () => {
  await expect400("{bad", "Invalid JSON body.");
  await expect400("", "Invalid JSON body.");
  await expect400('{"date": "2026-12-01",', "Invalid JSON body.");
});

test("valid JSON that isn't an object returns 400", async () => {
  for (const body of ["null", "[]", "[1,2]", "42", '"text"', "true"]) {
    await expect400(body, "Request body must be a JSON object.");
  }
});

test("a JSON object is returned as data", async () => {
  const result = await readJsonBody(request('{"workoutId":"w1","setNumber":1}'));
  assert.equal(result.success, true);
  assert.deepEqual(result.data, { workoutId: "w1", setNumber: 1 });
});

// Structural guard: every route handler must parse bodies through readJsonBody.
async function routeFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = await Promise.all(entries.map((entry) => {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return routeFiles(path);
    return entry.name === "route.ts" ? [path] : [];
  }));
  return files.flat();
}

test("no API route calls req.json() directly", async () => {
  const root = new URL("../app/api", import.meta.url).pathname;
  const files = await routeFiles(root);
  assert.ok(files.length >= 3, "expected to find API route files");
  for (const file of files) {
    const source = await readFile(file, "utf8");
    assert.doesNotMatch(source, /\.json\(\s*\)/, `${file.slice(root.length)} must use readJsonBody(req)`);
  }
});
