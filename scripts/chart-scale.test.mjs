import assert from "node:assert/strict";
import test from "node:test";

const { niceTicks, scale } = await import("../lib/chart-scale.ts");

test("niceTicks returns round values that enclose the data", () => {
  for (const [min, max] of [[35, 70], [20, 98.2], [0, 9], [1250, 8890], [27.5, 35]]) {
    const ticks = niceTicks(min, max);
    assert.ok(ticks[0] <= min && ticks.at(-1) >= max, `${min}-${max}: ${ticks}`);
    assert.ok(ticks.length >= 3 && ticks.length <= 7, `${min}-${max}: ${ticks}`);
  }
});

test("niceTicks handles a flat series", () => {
  const ticks = niceTicks(40, 40);
  assert.ok(ticks[0] < 40 && ticks.at(-1) > 40);
});

test("scale maps linearly and centres a flat domain", () => {
  assert.equal(scale(5, [0, 10], [0, 100]), 50);
  assert.equal(scale(0, [0, 10], [200, 0]), 200);
  assert.equal(scale(7, [7, 7], [0, 100]), 50);
});
