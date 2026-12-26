import test from "node:test";
import assert from "node:assert/strict";
import {
  createPlayer,
  GAME_RULES,
  resolveVirusCollisions,
  type World,
} from "./index.js";

test("a sufficiently large cell pops into fragments on virus collision", () => {
  const player = createPlayer("p1", "Player", { x: 500, y: 500 });
  player.cells[0]!.mass = 500;
  const virus = {
    id: "v1",
    position: { x: 500, y: 500 },
    mass: GAME_RULES.virusMass,
  };
  const world: World = {
    width: 1_000,
    height: 1_000,
    players: new Map([[player.id, player]]),
    food: new Map(),
    viruses: new Map([[virus.id, virus]]),
    tick: 1,
  };
  resolveVirusCollisions(world);
  assert.equal(world.viruses!.size, 0);
  assert.ok(player.cells.length > 1);
  assert.equal(
    player.cells.reduce((sum, cell) => sum + cell.mass, 0),
    500,
  );
  assert.ok(
    player.cells.every(
      (cell) => Math.hypot(cell.velocity.x, cell.velocity.y) >= 400,
    ),
  );
});
