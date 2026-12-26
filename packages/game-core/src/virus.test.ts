import test from "node:test";
import assert from "node:assert/strict";
import {
  createPlayer,
  GAME_RULES,
  resolveVirusCollisions,
  resolveVirusFeeding,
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

test("seven ejected pellets split a virus and preserve the parent virus", () => {
  const virus = {
    id: "feed-v1",
    position: { x: 500, y: 500 },
    mass: GAME_RULES.virusMass,
    feedCount: 6,
  };
  const pellet = {
    id: "ejected-1",
    position: { x: 590, y: 500 },
    mass: GAME_RULES.ejectMass,
    color: "#f4d35e",
    isEjected: true,
    ownerId: "feeder",
    velocity: { x: 650, y: 0 },
  };
  const world: World = {
    width: 1_000,
    height: 1_000,
    players: new Map(),
    food: new Map([[pellet.id, pellet]]),
    viruses: new Map([[virus.id, virus]]),
    tick: 1,
  };

  resolveVirusFeeding(world);

  assert.equal(world.food.size, 0);
  assert.equal(world.viruses!.size, 2);
  assert.equal(virus.feedCount, 0);
  const child = [...world.viruses!.values()].find(
    (item) => item.id !== virus.id,
  )!;
  assert.ok(child.velocity);
  assert.ok(Math.hypot(child.velocity.x, child.velocity.y) >= 2_500);
});
