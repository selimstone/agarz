import test from "node:test";
import assert from "node:assert/strict";
import { createPlayer, resolveCellMerging, splitPlayer } from "./index.js";

test("split cells merge after the configured delay when overlapping", () => {
  const player = createPlayer("p1", "Player", { x: 500, y: 500 });
  player.cells[0]!.mass = 200;
  splitPlayer(player);
  assert.equal(player.cells.length, 2);
  player.cells[1]!.position = { ...player.cells[0]!.position };
  resolveCellMerging(player, Date.now() + 20_000);
  assert.equal(player.cells.length, 1);
  assert.equal(player.cells[0]!.mass, 200);
});
