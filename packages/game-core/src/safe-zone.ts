import type { Player, World } from "./index.js";

export type SafeZoneConfig = {
  enabled: boolean;
  zoneCount: number;
  startDelayMs: number;
  shrinkIntervalMs: number;
  shrinkFactor: number;
  minimumRadius: number;
  damagePerSecond: number;
};

export type SafeZoneSnapshot = {
  id: string;
  x: number;
  y: number;
  radius: number;
  targetX: number;
  targetY: number;
  targetRadius: number;
  phase: number;
  startsAt: number;
  endsAt: number;
};

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

/** Builds the server-authoritative safe-zone schedule for a match. */
export function createSafeZoneSnapshot(
  world: Pick<World, "width" | "height">,
  matchStartedAt: number,
  now: number,
  config: SafeZoneConfig,
): SafeZoneSnapshot[] {
  if (
    !config.enabled ||
    !Number.isFinite(world.width) ||
    !Number.isFinite(world.height) ||
    world.width <= 0 ||
    world.height <= 0
  ) {
    return [];
  }

  const startDelayMs = Math.max(0, finiteOr(config.startDelayMs, 0));
  const startAt = finiteOr(matchStartedAt, now) + startDelayMs;
  if (finiteOr(now, startAt) < startAt) {
    return [];
  }

  const layouts = [
    [{ x: 0.5, y: 0.5, radius: 0.48 }],
    [
      { x: 0.32, y: 0.5, radius: 0.3 },
      { x: 0.68, y: 0.5, radius: 0.3 },
    ],
    [
      { x: 0.5, y: 0.28, radius: 0.27 },
      { x: 0.28, y: 0.68, radius: 0.27 },
      { x: 0.72, y: 0.68, radius: 0.27 },
    ],
    [
      { x: 0.3, y: 0.3, radius: 0.24 },
      { x: 0.7, y: 0.3, radius: 0.24 },
      { x: 0.3, y: 0.7, radius: 0.24 },
      { x: 0.7, y: 0.7, radius: 0.24 },
    ],
  ] as const;
  const zoneCount = Math.max(
    1,
    Math.min(4, Math.floor(finiteOr(config.zoneCount, 1))),
  );
  const layout = layouts[zoneCount - 1]!;
  const worldSize = Math.min(world.width, world.height);
  const intervalMs = Math.max(1_000, finiteOr(config.shrinkIntervalMs, 90_000));
  const shrinkFactor = Math.min(
    0.99,
    Math.max(0.5, finiteOr(config.shrinkFactor, 0.82)),
  );
  const elapsed = Math.max(0, finiteOr(now, startAt) - startAt);
  const phase = Math.floor(elapsed / intervalMs);
  const progress = (elapsed % intervalMs) / intervalMs;
  const phaseStartsAt = startAt + phase * intervalMs;

  return layout.map((point, index) => {
    const initialRadius = worldSize * point.radius;
    const minimumRadius = Math.min(
      initialRadius,
      Math.max(0, finiteOr(config.minimumRadius, 0)),
    );
    const phaseRadius = Math.max(
      minimumRadius,
      initialRadius * Math.pow(shrinkFactor, phase),
    );
    const targetRadius = Math.max(minimumRadius, phaseRadius * shrinkFactor);
    const radius = phaseRadius + (targetRadius - phaseRadius) * progress;
    const centerX = world.width * point.x;
    const centerY = world.height * point.y;

    return {
      id: `safe-zone-${index + 1}`,
      x: centerX,
      y: centerY,
      radius,
      targetX: centerX,
      targetY: centerY,
      targetRadius,
      phase,
      startsAt: phaseStartsAt,
      endsAt: phaseStartsAt + intervalMs,
    };
  });
}

export function isInsideSafeZone(
  position: { x: number; y: number },
  zone: Pick<SafeZoneSnapshot, "x" | "y" | "radius">,
): boolean {
  return Math.hypot(position.x - zone.x, position.y - zone.y) <= zone.radius;
}

/** Drains mass on the server for cells outside all active safe zones. */
export function applySafeZoneDamage(
  player: Player,
  zones: readonly SafeZoneSnapshot[],
  damagePerSecond: number,
  deltaMs: number,
  now = Date.now(),
): void {
  if (
    !player.alive ||
    zones.length === 0 ||
    !Number.isFinite(damagePerSecond) ||
    damagePerSecond <= 0 ||
    !Number.isFinite(deltaMs) ||
    deltaMs <= 0
  ) {
    return;
  }

  const damage = (damagePerSecond * Math.min(deltaMs, 250)) / 1_000;
  if (damage <= 0) return;

  player.cells = player.cells.filter((cell) => {
    if (zones.some((zone) => isInsideSafeZone(cell.position, zone))) {
      return true;
    }
    cell.mass = Math.max(0, cell.mass - damage);
    return cell.mass > 0;
  });

  if (player.cells.length === 0) {
    player.alive = false;
    player.deadAt = now;
  }
}
