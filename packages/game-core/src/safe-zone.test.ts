import test from "node:test";
import assert from "node:assert/strict";
import {
  applySafeZoneDamage,
  createSafeZoneSnapshot,
  isInsideSafeZone,
} from "./safe-zone.js";
import {
  createPlayer,
  randomPositionInSafeZones,
  type World,
} from "./index.js";

const world = { width: 10_000, height: 10_000 };
const config = {
  enabled: true,
  zoneCount: 1,
  startDelayMs: 0,
  shrinkIntervalMs: 1_000,
  shrinkFactor: 0.5,
  minimumRadius: 500,
  damagePerSecond: 20,
};

test("disabled safe zones do not produce client-visible zones", () => {
  assert.deepEqual(
    createSafeZoneSnapshot(world, 0, 10_000, { ...config, enabled: false }),
    [],
  );
});

test("safe zones remain hidden until their configured start delay", () => {
  assert.deepEqual(
    createSafeZoneSnapshot(world, 10_000, 10_500, {
      ...config,
      startDelayMs: 1_000,
    }),
    [],
  );
  assert.equal(
    createSafeZoneSnapshot(world, 10_000, 11_000, {
      ...config,
      startDelayMs: 1_000,
    }).length,
    1,
  );
});

test("safe-zone spawn helper keeps players inside an active zone", () => {
  const zone = createSafeZoneSnapshot(world, 0, 0, config)[0]!;
  let seed = 123456789;
  const random = () => {
    seed = (seed * 1_664_525 + 1_013_904_223) >>> 0;
    return seed / 4_294_967_296;
  };
  for (let index = 0; index < 100; index += 1) {
    const position = randomPositionInSafeZones(world, [zone], random);
    assert.equal(isInsideSafeZone(position, zone), true);
  }
});

test("safe-zone radius interpolates smoothly toward its next phase", () => {
  const initial = createSafeZoneSnapshot(world, 0, 0, config)[0]!;
  const halfway = createSafeZoneSnapshot(world, 0, 500, config)[0]!;
  const nextPhase = createSafeZoneSnapshot(world, 0, 1_000, config)[0]!;

  assert.equal(initial.radius, 4_800);
  assert.equal(initial.targetRadius, 2_400);
  assert.equal(halfway.radius, 3_600);
  assert.equal(nextPhase.radius, 2_400);
  assert.equal(nextPhase.phase, 1);
  assert.ok(nextPhase.radius <= initial.radius);
});

test("safe-zone radius stops at the configured minimum", () => {
  const final = createSafeZoneSnapshot(world, 0, 100_000, config)[0]!;
  assert.equal(final.radius, 500);
  assert.equal(final.targetRadius, 500);
});

test("multiple safe zones publish separate current and target circles", () => {
  const zones = createSafeZoneSnapshot(world, 0, 0, {
    ...config,
    zoneCount: 3,
  });
  assert.equal(zones.length, 3);
  assert.deepEqual(
    zones.map((zone) => zone.id),
    ["safe-zone-1", "safe-zone-2", "safe-zone-3"],
  );
  assert.notEqual(zones[0]!.x, zones[1]!.x);
});

test("safe-zone containment includes its boundary", () => {
  const zone = createSafeZoneSnapshot(world, 0, 0, config)[0]!;
  assert.equal(isInsideSafeZone({ x: 9_800, y: 5_000 }, zone), true);
  assert.equal(isInsideSafeZone({ x: 9_801, y: 5_000 }, zone), false);
});

test("safe-zone damage drains only cells outside the zone", () => {
  const player = createPlayer("safe-player", "Safe Player", {
    x: 5_000,
    y: 5_000,
  });
  player.cells[0]!.mass = 100;
  const outside = {
    ...player.cells[0]!,
    id: "safe-player:outside",
    position: { x: 9_900, y: 5_000 },
    mass: 100,
  };
  player.cells.push(outside);
  const zone = createSafeZoneSnapshot(world, 0, 0, config)[0]!;

  applySafeZoneDamage(player, [zone], 80, 250, 1_000);

  assert.equal(player.cells.length, 2);
  assert.equal(player.cells[0]!.mass, 100);
  assert.equal(outside.mass, 80);
  assert.equal(player.alive, true);
});

test("zone damage removes depleted cells and starts the existing respawn lifecycle", () => {
  const player = createPlayer("exposed", "Exposed", { x: 9_900, y: 5_000 });
  player.cells[0]!.mass = 1;
  const zone = createSafeZoneSnapshot(world, 0, 0, config)[0]!;

  applySafeZoneDamage(player, [zone], 20, 50, 123_456);

  assert.equal(player.cells.length, 0);
  assert.equal(player.alive, false);
  assert.equal(player.deadAt, 123_456);
});

test("damage is capped per simulation update to avoid lag spikes", () => {
  const player = createPlayer("lag-safe", "Lag Safe", { x: 9_900, y: 5_000 });
  player.cells[0]!.mass = 100;
  const zone = createSafeZoneSnapshot(world, 0, 0, config)[0]!;

  applySafeZoneDamage(player, [zone], 20, 5_000);

  assert.equal(player.cells[0]!.mass, 95);
});

test("safe-zone helpers accept a world-shaped input without mutable world state", () => {
  const player = createPlayer("world-shape", "World Shape", {
    x: 5_000,
    y: 5_000,
  });
  const sampleWorld: Pick<World, "width" | "height"> = world;
  const zone = createSafeZoneSnapshot(sampleWorld, 0, 0, config)[0]!;
  assert.equal(isInsideSafeZone(player.cells[0]!.position, zone), true);
});
