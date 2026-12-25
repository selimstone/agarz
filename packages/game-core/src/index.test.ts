import test from "node:test";
import assert from "node:assert/strict";
import { createPlayer, radiusFromMass, splitPlayer } from "./index.js";

test("radius is derived from non-negative mass", () => {
  assert.equal(radiusFromMass(0), 0);
  assert.equal(radiusFromMass(100), 100);
  assert.equal(radiusFromMass(-10), 0);
});

test("split divides mass without creating or losing mass", () => {
  const player = createPlayer("p1", "Player", { x: 500, y: 500 });
  player.cells[0]!.mass = 160;
  splitPlayer(player);
  assert.equal(player.cells.length, 2);
  assert.equal(player.cells.reduce((sum, cell) => sum + cell.mass, 0), 160);
});
