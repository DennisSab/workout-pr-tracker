import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";

// The manifest and icons are what make "Add to Home Screen" install WorkoutPR
// as a full-screen app. These checks fail if a field or icon file goes missing.

const { default: manifest } = await import("../app/manifest.ts");
const m = manifest();

test("manifest describes an installable standalone app", () => {
  assert.equal(m.name, "WorkoutPR");
  assert.equal(m.short_name, "WorkoutPR");
  assert.equal(m.start_url, "/");
  assert.equal(m.scope, "/");
  assert.equal(m.display, "standalone");
  assert.match(m.theme_color, /^#[0-9a-f]{6}$/i);
  assert.match(m.background_color, /^#[0-9a-f]{6}$/i);
});

test("manifest has 192 and 512 icons plus a maskable icon, and the files exist", async () => {
  const sizes = m.icons.map((icon) => icon.sizes);
  assert.ok(sizes.includes("192x192"));
  assert.ok(sizes.includes("512x512"));
  assert.ok(m.icons.some((icon) => icon.purpose === "maskable"));
  for (const icon of m.icons) {
    assert.ok(icon.src.startsWith("/"), `${icon.src} must be root-relative`);
    await access(new URL(`../public${icon.src}`, import.meta.url));
  }
});

test("iOS home-screen icon and web app metadata are present", async () => {
  await access(new URL("../app/apple-icon.png", import.meta.url));
  const layout = await readFile(new URL("../app/layout.tsx", import.meta.url), "utf8");
  assert.match(layout, /appleWebApp:\s*{[^}]*capable:\s*true/);
  assert.match(layout, /themeColor:/);
});
