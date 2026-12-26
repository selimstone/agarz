import test from "node:test";
import assert from "node:assert/strict";
import { createPlayer, resolveFoodConsumption, type World } from "./index.js";

test("cell consumes nearby food and food is removed exactly once", () => {
  const player = createPlayer("p1", "Player", { x: 200, y: 200 });
  const food = {
    id: "f1",
    position: { x: 205, y: 200 },
    mass: 2,
    color: "#fff",
  };
  const world: World = {
    width: 1_000,
    height: 1_000,
    players: new Map([[player.id, player]]),
    food: new Map([[food.id, food]]),
    tick: 1,
  };
  resolveFoodConsumption(world);
  assert.equal(player.cells[0]!.mass, 32);
  assert.equal(world.food.size, 0);
});
