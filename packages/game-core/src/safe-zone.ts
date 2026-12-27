import type { Player, World } from "./index.js";

export type SafeZoneConfig = {
  enabled: boolean;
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

/**
 * Build the authoritative safe-zone state for a match.
 *
 * The circle is intentionally centered on the arena: the client bundle only
 * exposes the wire shape, not the original server's zone-placement algorithm.
 * The returned array keeps the protocol extensible for multiple zones.
 */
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

  const initialRadius = Math.min(world.width, world.height) * 0.48;
  const minimumRadius = Math.min(
    initialRadius,
    Math.max(0, finiteOr(config.minimumRadius, 0)),
  );
  const startDelayMs = Math.max(0, finiteOr(config.startDelayMs, 0));
  const intervalMs = Math.max(1_000, finiteOr(config.shrinkIntervalMs, 90_000));
  const shrinkFactor = Math.min(
    0.99,
    Math.max(0.5, finiteOr(config.shrinkFactor, 0.82)),
  );
  const startAt = finiteOr(matchStartedAt, now) + startDelayMs;
  const elapsed = Math.max(0, finiteOr(now, startAt) - startAt);
  const phase = Math.floor(elapsed / intervalMs);
  const progress = (elapsed % intervalMs) / intervalMs;
  const phaseRadius = Math.max(
    minimumRadius,
    initialRadius * Math.pow(shrinkFactor, phase),
  );
  const targetRadius = Math.max(minimumRadius, phaseRadius * shrinkFactor);
  const radius = phaseRadius + (targetRadius - phaseRadius) * progress;
  const centerX = world.width / 2;
  const centerY = world.height / 2;
  const phaseStartsAt = startAt + phase * intervalMs;

  return [
    {
      id: "safe-zone-main",
      x: centerX,
      y: centerY,
      radius,
      targetX: centerX,
      targetY: centerY,
      targetRadius,
      phase,
      startsAt: phaseStartsAt,
      endsAt: phaseStartsAt + intervalMs,
    },
  ];
}

export function isInsideSafeZone(
  position: { x: number; y: number },
  zone: Pick<SafeZoneSnapshot, "x" | "y" | "radius">,
): boolean {
  return Math.hypot(position.x - zone.x, position.y - zone.y) <= zone.radius;
}

/**
 * Apply server-authoritative mass drain to cells outside every active zone.
 * A cell is removed at zero mass; a player is marked dead only when no cells
 * remain, allowing the existing respawn flow to handle the next life.
 */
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
    const insideAnyZone = zones.some((zone) =>
      isInsideSafeZone(cell.position, zone),
    );
    if (insideAnyZone) return true;
    cell.mass = Math.max(0, cell.mass - damage);
    return cell.mass > 0;
  });

  if (player.cells.length === 0) {
    player.alive = false;
    player.deadAt = now;
  }
}
