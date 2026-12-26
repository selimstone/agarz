import test from "node:test";
import assert from "node:assert/strict";
import { createPlayer, resolvePlayerConsumption, type World } from "./index.js";

test("larger cell consumes a smaller overlapping opponent cell", () => {
  const hunter = createPlayer("hunter", "Hunter", { x: 500, y: 500 });
  hunter.cells[0]!.mass = 200;
  const victim = createPlayer("victim", "Victim", { x: 510, y: 500 });
  victim.cells[0]!.mass = 30;
  const world: World = {
    width: 1_000,
    height: 1_000,
    players: new Map([
      [hunter.id, hunter],
      [victim.id, victim],
    ]),
    food: new Map(),
    tick: 1,
  };
  resolvePlayerConsumption(world);
  assert.equal(victim.alive, false);
  assert.equal(victim.cells.length, 0);
  assert.equal(hunter.cells[0]!.mass, 230);
});
