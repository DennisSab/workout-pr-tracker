import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

// Google only publishes the OAuth app if it can read the privacy policy, and
// users must be able to read it before signing in, so /privacy must never
// require a session. These checks are structural: they fail if the page
// starts depending on auth.

const privacyPage = await readFile(
  new URL("../app/privacy/page.tsx", import.meta.url),
  "utf8"
);
const loginPage = await readFile(
  new URL("../app/login/page.tsx", import.meta.url),
  "utf8"
);

test("privacy page does not depend on a session", () => {
  assert.doesNotMatch(privacyPage, /from\s+["']@\/auth["']/);
  assert.doesNotMatch(privacyPage, /from\s+["']@\/lib\/auth-user["']/);
  assert.doesNotMatch(privacyPage, /\bauth\(\)/);
  assert.doesNotMatch(privacyPage, /\bredirect\(/);
  assert.doesNotMatch(privacyPage, /from\s+["']next\/headers["']/);
});

test("privacy page has a real contact email", () => {
  const match = privacyPage.match(/const CONTACT_EMAIL = "([^"]+)";/);
  assert.ok(match, "CONTACT_EMAIL constant is missing");
  assert.match(match[1], /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i);
});

test("login page links to the privacy policy", () => {
  assert.match(loginPage, /href="\/privacy"/);
});
