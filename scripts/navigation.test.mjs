import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const { NAV_ITEMS, showsTabBar } = await import("../lib/navigation.ts");

const activeFor = (pathname) => NAV_ITEMS.filter((item) => item.match(pathname)).map((item) => item.label);

test("tabs, in order, with the agreed routes", () => {
  assert.deepEqual(
    NAV_ITEMS.map(({ label, href }) => [label, href]),
    [["Today", "/"], ["Log", "/workouts/new"], ["History", "/workouts"], ["Progress", "/progress"], ["Profile", "/account"]]
  );
  assert.equal(new Set(NAV_ITEMS.map((item) => item.href)).size, NAV_ITEMS.length, "no duplicated hrefs");
});

test("exactly one tab is active on each app page", () => {
  const cases = {
    "/": "Today",
    "/workouts/new": "Log",
    "/workouts": "History",
    "/workouts/abc-123/edit": "History",
    "/progress": "Progress",
    "/exercises/abc-123": "Progress",
    "/account": "Profile",
  };
  for (const [pathname, label] of Object.entries(cases)) {
    assert.deepEqual(activeFor(pathname), [label], pathname);
  }
});

test("no tab claims pages it doesn't own", () => {
  for (const pathname of ["/login", "/privacy", "/workouts/new/extra", "/exercises", "/accounts", "/progressive"]) {
    assert.deepEqual(activeFor(pathname), [], pathname);
  }
});

test("the tab bar is hidden before sign-in", () => {
  assert.equal(showsTabBar("/login"), false);
  assert.equal(showsTabBar("/privacy"), false);
  for (const pathname of ["/", "/workouts", "/workouts/new", "/progress", "/account"]) {
    assert.equal(showsTabBar(pathname), true, pathname);
  }
});

test("both navs use NAV_ITEMS and neither hardcodes routes", async () => {
  for (const file of ["../components/ui/BottomTabBar.tsx", "../components/ui/NavigationLinks.tsx"]) {
    const source = await readFile(new URL(file, import.meta.url), "utf8");
    assert.match(source, /NAV_ITEMS\.map/, file);
    assert.doesNotMatch(source, /href="\//, file);
    assert.match(source, /aria-current=\{active \? "page" : undefined\}/, file);
  }
});
