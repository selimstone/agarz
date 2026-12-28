import test from "node:test";
import assert from "node:assert/strict";
import {
  GAME_RULES,
  clampToWorld,
  createPlayer,
  ejectMass,
  radiusFromMass,
  splitPlayer,
  movePlayer,
  moveEjectedFood,
} from "./index.js";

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
  assert.equal(
    player.cells.reduce((sum, cell) => sum + cell.mass, 0),
    160,
  );
});

test("successive split inputs create up to twenty-five cells without losing mass", () => {
  const player = createPlayer("splitter", "Splitter", { x: 5_000, y: 5_000 });
  player.cells[0]!.mass = 1_280;

  for (const expectedCells of [2, 4, 8, 16, 25]) {
    splitPlayer(player);
    assert.equal(player.cells.length, expectedCells);
    assert.equal(
      player.cells.reduce((sum, cell) => sum + cell.mass, 0),
      1_280,
    );
  }

  splitPlayer(player);
  assert.equal(player.cells.length, GAME_RULES.maxCells);
  assert.equal(
    player.cells.reduce((sum, cell) => sum + cell.mass, 0),
    1_280,
  );
});

test("starter cells can split and eject from the default spawn mass", () => {
  const splitCandidate = createPlayer("starter-split", "Starter", {
    x: 5_000,
    y: 5_000,
  });
  assert.equal(splitCandidate.cells[0]!.mass, GAME_RULES.startMass);
  splitPlayer(splitCandidate);
  assert.equal(splitCandidate.cells.length, 2);
  assert.equal(
    splitCandidate.cells.reduce((sum, cell) => sum + cell.mass, 0),
    GAME_RULES.startMass,
  );

  const ejectCandidate = createPlayer("starter-eject", "Starter", {
    x: 5_000,
    y: 5_000,
  });
  ejectCandidate.target = { x: 9_000, y: 5_000 };
  const ejected: Parameters<Parameters<typeof ejectMass>[1]>[0][] = [];
  ejectMass(ejectCandidate, (food) => ejected.push(food));
  assert.equal(ejected.length, 1);
  assert.equal(
    ejectCandidate.cells[0]!.mass + ejected[0]!.mass,
    GAME_RULES.startMass,
  );
});

test("ejected mass is represented by visible food with the configured mass", () => {
  const player = createPlayer("ejector", "Ejector", { x: 5_000, y: 5_000 });
  player.cells[0]!.mass = 100;
  player.target = { x: 9_000, y: 5_000 };
  const ejected: Parameters<Parameters<typeof ejectMass>[1]>[0][] = [];

  ejectMass(player, (food) => ejected.push(food));

  assert.equal(ejected.length, 1);
  assert.equal(ejected[0]!.mass, GAME_RULES.ejectMass);
  assert.equal(ejected[0]!.color, "#f4d35e");
  assert.equal(player.cells[0]!.mass, 100 - GAME_RULES.ejectMass);
});

test("world dimensions and clamping support the expanded 10,000-unit arena", () => {
  assert.equal(GAME_RULES.worldWidth, 10_000);
  assert.equal(GAME_RULES.worldHeight, 10_000);
  assert.deepEqual(
    clampToWorld({ x: 10_500, y: -200 }, 10, {
      width: GAME_RULES.worldWidth,
      height: GAME_RULES.worldHeight,
    }),
    { x: 9_990, y: 10 },
  );
  assert.equal(GAME_RULES.foodTargetCount, 1_450);
  assert.equal(GAME_RULES.virusTargetCount, 42);
});

test("movement uses seconds rather than multiplying every tick by 60", () => {
  const player = createPlayer("slow-start", "Slow Start", { x: 500, y: 500 });
  player.target = { x: 9_000, y: 500 };
  const world: import("./index.js").World = {
    width: GAME_RULES.worldWidth,
    height: GAME_RULES.worldHeight,
    players: new Map([[player.id, player]]),
    food: new Map(),
    viruses: new Map(),
    tick: 1,
  };

  movePlayer(player, 1_000 / 30, world);

  const travelled = player.cells[0]!.position.x - 500;
  assert.ok(travelled > 0, "the cell should move toward its target");
  assert.ok(
    travelled < 12,
    `a 30 Hz tick should move a starter cell only a few world units, got ${travelled}`,
  );
});

test("ejected mass receives an impulse and moves in the authoritative world", () => {
  const player = createPlayer("eject-motion", "Eject Motion", {
    x: 5_000,
    y: 5_000,
  });
  player.cells[0]!.mass = 100;
  player.target = { x: 9_000, y: 5_000 };
  const world: import("./index.js").World = {
    width: GAME_RULES.worldWidth,
    height: GAME_RULES.worldHeight,
    players: new Map([[player.id, player]]),
    food: new Map(),
    viruses: new Map(),
    tick: 1,
  };
  ejectMass(player, (food) => {
    const id = "ejected";
    world.food.set(id, { ...food, id });
  });
  const pellet = world.food.get("ejected")!;
  const startX = pellet.position.x;

  moveEjectedFood(world, 1_000 / 30);

  assert.ok(pellet.position.x > startX + 5);
  assert.ok(pellet.velocity);
});

test("split cells receive a meaningful server-side launch impulse", () => {
  const player = createPlayer("split-motion", "Split Motion", {
    x: 5_000,
    y: 5_000,
  });
  player.cells[0]!.mass = 160;
  player.target = { x: 9_000, y: 5_000 };

  splitPlayer(player);

  assert.ok(
    Math.hypot(player.cells[1]!.velocity.x, player.cells[1]!.velocity.y) >= 500,
  );
});

test("larger cells move more slowly than starter cells", () => {
  const starter = createPlayer("speed-starter", "Starter", {
    x: 1_000,
    y: 1_000,
  });
  const heavy = createPlayer("speed-heavy", "Heavy", { x: 1_000, y: 2_000 });
  heavy.cells[0]!.mass = 1_000;
  starter.target = { x: 9_000, y: 1_000 };
  heavy.target = { x: 9_000, y: 2_000 };
  const world: import("./index.js").World = {
    width: GAME_RULES.worldWidth,
    height: GAME_RULES.worldHeight,
    players: new Map([
      [starter.id, starter],
      [heavy.id, heavy],
    ]),
    food: new Map(),
    viruses: new Map(),
    tick: 1,
  };

  movePlayer(starter, 1_000 / 30, world);
  movePlayer(heavy, 1_000 / 30, world);

  const starterTravel = starter.cells[0]!.position.x - 1_000;
  const heavyTravel = heavy.cells[0]!.position.x - 1_000;
  assert.ok(heavyTravel < starterTravel);
});
