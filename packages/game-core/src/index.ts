export type Vec2 = { x: number; y: number };

export type Cell = {
  id: string;
  ownerId: string;
  position: Vec2;
  mass: number;
  velocity: Vec2;
  mergeAt?: number;
};

export type Food = {
  id: string;
  position: Vec2;
  mass: number;
  color: string;
  velocity?: Vec2;
  isEjected?: boolean;
  ownerId?: string;
};

export type Virus = {
  id: string;
  position: Vec2;
  mass: number;
  velocity?: Vec2;
  feedCount?: number;
};

export type Player = {
  id: string;
  name: string;
  cells: Cell[];
  target: Vec2;
  alive: boolean;
  deadAt?: number;
  accountId?: string;
  membershipNumber?: number;
  clanTag?: string;
  teamId?: string;
  teamCode?: string;
  skinUrl?: string;
  /** Original skin asset reference captured for historical match records. */
  skinSourceUrl?: string;
  /** Whether the captured skin was public when the player used it. */
  skinIsPublic?: boolean;
};

export type World = {
  width: number;
  height: number;
  players: Map<string, Player>;
  food: Map<string, Food>;
  viruses?: Map<string, Virus>;
  tick: number;
};

export const GAME_RULES = {
  worldWidth: 10_000,
  worldHeight: 10_000,
  startMass: 30,
  maxCells: 25,
  minSplitMass: 30,
  ejectMass: 20,
  minEjectMass: 20,
  playerSpeedFactor: 4.2,
  splitImpulseSpeed: 520,
  ejectImpulseSpeed: 650,
  virusImpulseSpeed: 420,
  virusSplitImpulseSpeed: 2_500,
  virusFeedsToSplit: 7,
  foodMass: 2,
  foodTargetCount: 1_450,
  virusMass: 100,
  virusTargetCount: 42,
  virusMaxCount: 84,
  mergeDelayMs: 15_000,
} as const;

export function radiusFromMass(mass: number): number {
  return Math.sqrt(Math.max(0, mass) * 100);
}

export function clampToWorld(
  position: Vec2,
  radius: number,
  world: Pick<World, "width" | "height">,
): Vec2 {
  return {
    x: Math.min(world.width - radius, Math.max(radius, position.x)),
    y: Math.min(world.height - radius, Math.max(radius, position.y)),
  };
}

export function randomPositionInSafeZones(
  world: Pick<World, "width" | "height">,
  zones: readonly { x: number; y: number; radius: number }[],
  random: () => number = Math.random,
): Vec2 {
  if (zones.length === 0) {
    return {
      x: random() * world.width,
      y: random() * world.height,
    };
  }

  const viableZones = zones
    .filter((zone) => zone.radius > 1)
    .sort((a, b) => b.radius - a.radius);
  if (viableZones.length === 0) {
    return clampToWorld({ x: world.width / 2, y: world.height / 2 }, 1, world);
  }

  const zone = viableZones[0]!;
  const radius = Math.max(1, zone.radius);
  for (let attempt = 0; attempt < 32; attempt += 1) {
    const angle = random() * Math.PI * 2;
    const distance = Math.sqrt(random()) * Math.max(1, radius - 24);
    const position = {
      x: zone.x + Math.cos(angle) * distance,
      y: zone.y + Math.sin(angle) * distance,
    };
    if (
      position.x >= 1 &&
      position.x <= world.width - 1 &&
      position.y >= 1 &&
      position.y <= world.height - 1
    ) {
      return position;
    }
  }

  return clampToWorld({ x: zone.x, y: zone.y }, 1, world);
}

export function movePlayer(
  player: Player,
  deltaMs: number,
  world: World,
): void {
  const dt = Math.min(Math.max(deltaMs, 0), 50) / 1000;
  for (const cell of player.cells) {
    const dx = player.target.x - cell.position.x;
    const dy = player.target.y - cell.position.y;
    const distance = Math.hypot(dx, dy);
    const speed =
      (GAME_RULES.playerSpeedFactor * 100) /
      Math.pow(Math.max(cell.mass, 1), 0.22);
    // Speed is in world units per second; delta is applied exactly once.
    const step = distance < 1 ? 0 : Math.min(distance, speed * dt);
    const directionX = distance < 1 ? 0 : dx / distance;
    const directionY = distance < 1 ? 0 : dy / distance;
    cell.position = clampToWorld(
      {
        x: cell.position.x + directionX * step + cell.velocity.x * dt,
        y: cell.position.y + directionY * step + cell.velocity.y * dt,
      },
      radiusFromMass(cell.mass),
      world,
    );
    cell.velocity.x *= Math.pow(0.08, dt);
    cell.velocity.y *= Math.pow(0.08, dt);
  }
}

export function createPlayer(
  id: string,
  name: string,
  position: Vec2,
  accountId?: string,
  clanTag?: string,
  skinUrl?: string,
  teamId?: string,
  teamCode?: string,
  skinSourceUrl?: string,
  skinIsPublic = false,
): Player {
  return {
    id,
    name: name.slice(0, 24),
    target: position,
    alive: true,
    accountId,
    clanTag,
    teamId,
    teamCode,
    skinUrl,
    skinSourceUrl,
    skinIsPublic,
    cells: [
      {
        id: `${id}:0`,
        ownerId: id,
        position: { ...position },
        mass: GAME_RULES.startMass,
        velocity: { x: 0, y: 0 },
      },
    ],
  };
}

let nextCellSequence = 0;
let nextVirusSequence = 0;

export function splitPlayer(player: Player): void {
  if (player.cells.length >= GAME_RULES.maxCells) return;
  const additions: Cell[] = [];
  for (const cell of player.cells) {
    if (player.cells.length + additions.length >= GAME_RULES.maxCells) break;
    if (cell.mass < GAME_RULES.minSplitMass) continue;
    const angle = Math.atan2(
      player.target.y - cell.position.y,
      player.target.x - cell.position.x,
    );
    const childMass = cell.mass / 2;
    const mergeDelay = Math.min(60_000, 8_000 + childMass);
    const mergeAt = Date.now() + mergeDelay;
    cell.mass = childMass;
    cell.mergeAt = mergeAt;
    additions.push({
      id: `${cell.id}:s${++nextCellSequence}`,
      ownerId: player.id,
      mass: childMass,
      position: clampToWorld(
        {
          x: cell.position.x + Math.cos(angle) * radiusFromMass(childMass),
          y: cell.position.y + Math.sin(angle) * radiusFromMass(childMass),
        },
        radiusFromMass(childMass),
        { width: GAME_RULES.worldWidth, height: GAME_RULES.worldHeight },
      ),
      velocity: {
        x: Math.cos(angle) * GAME_RULES.splitImpulseSpeed,
        y: Math.sin(angle) * GAME_RULES.splitImpulseSpeed,
      },
      mergeAt,
    });
  }
  player.cells.push(...additions);
}

export function ejectMass(
  player: Player,
  createFood: (food: Omit<Food, "id">) => void,
): void {
  for (const cell of player.cells) {
    if (cell.mass < GAME_RULES.minEjectMass) continue;
    const angle = Math.atan2(
      player.target.y - cell.position.y,
      player.target.x - cell.position.x,
    );
    cell.mass -= GAME_RULES.ejectMass;
    createFood({
      position: clampToWorld(
        {
          x:
            cell.position.x +
            Math.cos(angle) * (radiusFromMass(cell.mass) + 12),
          y:
            cell.position.y +
            Math.sin(angle) * (radiusFromMass(cell.mass) + 12),
        },
        4,
        { width: GAME_RULES.worldWidth, height: GAME_RULES.worldHeight },
      ),
      mass: GAME_RULES.ejectMass,
      color: "#f4d35e",
      velocity: {
        x: Math.cos(angle) * GAME_RULES.ejectImpulseSpeed,
        y: Math.sin(angle) * GAME_RULES.ejectImpulseSpeed,
      },
      isEjected: true,
      ownerId: player.id,
    });
  }
}

function createSpatialHash<T>(
  items: Iterable<T>,
  cellSize: number,
  getPosition: (item: T) => Vec2,
): Map<string, T[]> {
  const grid = new Map<string, T[]>();
  for (const item of items) {
    const position = getPosition(item);
    const key = `${Math.floor(position.x / cellSize)}:${Math.floor(position.y / cellSize)}`;
    const bucket = grid.get(key) ?? [];
    bucket.push(item);
    grid.set(key, bucket);
  }
  return grid;
}

function querySpatialHash<T>(
  grid: Map<string, T[]>,
  position: Vec2,
  radius: number,
  cellSize: number,
): T[] {
  const minX = Math.floor((position.x - radius) / cellSize);
  const maxX = Math.floor((position.x + radius) / cellSize);
  const minY = Math.floor((position.y - radius) / cellSize);
  const maxY = Math.floor((position.y + radius) / cellSize);
  const found: T[] = [];
  for (let x = minX; x <= maxX; x += 1) {
    for (let y = minY; y <= maxY; y += 1) {
      const bucket = grid.get(`${x}:${y}`);
      if (bucket) found.push(...bucket);
    }
  }
  return found;
}

export function moveEjectedFood(world: World, deltaMs: number): void {
  const dt = Math.min(Math.max(deltaMs, 0), 50) / 1_000;
  if (dt === 0) return;

  for (const food of world.food.values()) {
    if (!food.velocity) continue;
    food.position = clampToWorld(
      {
        x: food.position.x + food.velocity.x * dt,
        y: food.position.y + food.velocity.y * dt,
      },
      4,
      world,
    );
    const damping = Math.pow(0.04, dt);
    food.velocity.x *= damping;
    food.velocity.y *= damping;
    if (Math.hypot(food.velocity.x, food.velocity.y) < 8) {
      food.velocity = undefined;
    }
  }

  for (const virus of world.viruses?.values() ?? []) {
    if (!virus.velocity) continue;
    const radius = radiusFromMass(virus.mass);
    const nextX = virus.position.x + virus.velocity.x * dt;
    const nextY = virus.position.y + virus.velocity.y * dt;
    const hitX = nextX <= radius || nextX >= world.width - radius;
    const hitY = nextY <= radius || nextY >= world.height - radius;
    virus.position = clampToWorld({ x: nextX, y: nextY }, radius, world);
    if (hitX) virus.velocity.x *= -1;
    if (hitY) virus.velocity.y *= -1;
    const damping = Math.pow(0.04, dt);
    virus.velocity.x *= damping;
    virus.velocity.y *= damping;
    if (Math.hypot(virus.velocity.x, virus.velocity.y) < 8) {
      virus.velocity = undefined;
    }
  }
}

export function resolveVirusFeeding(world: World): void {
  const viruses = world.viruses;
  if (!viruses || viruses.size === 0) return;
  const spawned: Virus[] = [];
  const cellSize = 320;
  const virusGrid = createSpatialHash(
    viruses.values(),
    cellSize,
    (virus) => virus.position,
  );
  const maxVirusRadius = Math.max(
    ...[...viruses.values()].map((virus) => radiusFromMass(virus.mass)),
  );

  for (const food of world.food.values()) {
    if (!food.isEjected) continue;
    const candidates = querySpatialHash(
      virusGrid,
      food.position,
      maxVirusRadius + 4,
      cellSize,
    );
    for (const virus of candidates) {
      const distance = Math.hypot(
        virus.position.x - food.position.x,
        virus.position.y - food.position.y,
      );
      if (distance > radiusFromMass(virus.mass) + 4) continue;

      world.food.delete(food.id);
      virus.feedCount = (virus.feedCount ?? 0) + 1;
      if (virus.feedCount >= GAME_RULES.virusFeedsToSplit) {
        if (viruses.size + spawned.length >= GAME_RULES.virusMaxCount) {
          virus.feedCount = GAME_RULES.virusFeedsToSplit - 1;
          break;
        }
        const direction = food.velocity ?? {
          x: food.position.x - virus.position.x,
          y: food.position.y - virus.position.y,
        };
        const angle =
          Math.hypot(direction.x, direction.y) > 0
            ? Math.atan2(direction.y, direction.x)
            : 0;
        const radius = radiusFromMass(virus.mass);
        spawned.push({
          id: `${virus.id}:f${++nextVirusSequence}`,
          position: clampToWorld(
            {
              x: virus.position.x + Math.cos(angle) * (radius + 8),
              y: virus.position.y + Math.sin(angle) * (radius + 8),
            },
            radius,
            world,
          ),
          mass: virus.mass,
          velocity: {
            x: Math.cos(angle) * GAME_RULES.virusSplitImpulseSpeed,
            y: Math.sin(angle) * GAME_RULES.virusSplitImpulseSpeed,
          },
          feedCount: 0,
        });
        virus.feedCount = 0;
      }
      break;
    }
  }

  for (const virus of spawned) viruses.set(virus.id, virus);
}

export function resolveFoodConsumption(world: World): void {
  const cellSize = 180;
  const foodGrid = createSpatialHash(
    world.food.values(),
    cellSize,
    (food) => food.position,
  );
  for (const player of world.players.values()) {
    for (const cell of player.cells) {
      const candidates = querySpatialHash(
        foodGrid,
        cell.position,
        radiusFromMass(cell.mass),
        cellSize,
      );
      for (const food of candidates) {
        if (!world.food.has(food.id)) continue;
        const distance = Math.hypot(
          cell.position.x - food.position.x,
          cell.position.y - food.position.y,
        );
        if (distance <= radiusFromMass(cell.mass)) {
          cell.mass += food.mass;
          world.food.delete(food.id);
        }
      }
    }
  }
}

export function resolvePlayerConsumption(world: World): void {
  type CellRef = { player: Player; cell: Cell };
  const cellRefs: CellRef[] = [];
  for (const player of world.players.values()) {
    for (const cell of player.cells) cellRefs.push({ player, cell });
  }
  if (cellRefs.length === 0) return;

  const cellSize = 320;
  const grid = createSpatialHash(
    cellRefs,
    cellSize,
    (entry) => entry.cell.position,
  );
  const maxRadius = Math.max(
    ...cellRefs.map((entry) => radiusFromMass(entry.cell.mass)),
  );
  const consumed = new Set<string>();

  for (const hunter of world.players.values()) {
    if (!hunter.alive) continue;
    for (const hunterCell of [...hunter.cells]) {
      if (consumed.has(hunterCell.id) || !hunter.alive) continue;
      const candidates = querySpatialHash(
        grid,
        hunterCell.position,
        radiusFromMass(hunterCell.mass) + maxRadius,
        cellSize,
      );
      for (const candidate of candidates) {
        const victim = candidate.player;
        const victimCell = candidate.cell;
        if (
          victim.id === hunter.id ||
          !victim.alive ||
          consumed.has(victimCell.id)
        )
          continue;
        const hunterRadius = radiusFromMass(hunterCell.mass);
        const victimRadius = radiusFromMass(victimCell.mass);
        const distance = Math.hypot(
          hunterCell.position.x - victimCell.position.x,
          hunterCell.position.y - victimCell.position.y,
        );
        if (
          hunterCell.mass < victimCell.mass * 1.25 ||
          distance >= hunterRadius - victimRadius * 0.35
        )
          continue;

        consumed.add(victimCell.id);
        victim.cells = victim.cells.filter((cell) => cell.id !== victimCell.id);
        hunterCell.mass += victimCell.mass;
        if (victim.cells.length === 0) {
          victim.alive = false;
          victim.deadAt = Date.now();
        }
      }
    }
  }
}

export function resolveCellMerging(player: Player, now = Date.now()): void {
  const cells = [...player.cells];
  const removed = new Set<string>();
  for (let i = 0; i < cells.length; i += 1) {
    const first = cells[i]!;
    if (removed.has(first.id)) continue;
    for (let j = i + 1; j < cells.length; j += 1) {
      const second = cells[j]!;
      if (removed.has(second.id)) continue;
      if (now < (first.mergeAt ?? 0) || now < (second.mergeAt ?? 0)) continue;
      const distance = Math.hypot(
        first.position.x - second.position.x,
        first.position.y - second.position.y,
      );
      if (
        distance <=
        Math.max(radiusFromMass(first.mass), radiusFromMass(second.mass)) * 0.8
      ) {
        first.mass += second.mass;
        removed.add(second.id);
      }
    }
  }
  player.cells = cells.filter((cell) => !removed.has(cell.id));
}

export function resolveVirusCollisions(world: World): void {
  if (!world.viruses) return;
  for (const player of world.players.values()) {
    if (!player.alive) continue;
    for (const cell of [...player.cells]) {
      for (const [virusId, virus] of world.viruses) {
        const distance = Math.hypot(
          cell.position.x - virus.position.x,
          cell.position.y - virus.position.y,
        );
        const cellRadius = radiusFromMass(cell.mass);
        const virusRadius = radiusFromMass(virus.mass);
        if (
          cell.mass < virus.mass * 1.5 ||
          distance > cellRadius + virusRadius * 0.35
        )
          continue;

        const slots = GAME_RULES.maxCells - player.cells.length;
        if (slots < 1) continue;
        const fragmentCount = Math.min(slots + 1, 8);
        const fragmentMass = cell.mass / fragmentCount;
        const baseAngle = Math.atan2(
          cell.position.y - virus.position.y,
          cell.position.x - virus.position.x,
        );
        const fragments: Cell[] = [];
        for (let index = 0; index < fragmentCount; index += 1) {
          const angle = baseAngle + (Math.PI * 2 * index) / fragmentCount;
          fragments.push({
            id: `${cell.id}:v${++nextCellSequence}`,
            ownerId: player.id,
            mass: fragmentMass,
            position: clampToWorld(
              {
                x: cell.position.x + Math.cos(angle) * (virusRadius + 8),
                y: cell.position.y + Math.sin(angle) * (virusRadius + 8),
              },
              radiusFromMass(fragmentMass),
              world,
            ),
            velocity: {
              x: Math.cos(angle) * GAME_RULES.virusImpulseSpeed,
              y: Math.sin(angle) * GAME_RULES.virusImpulseSpeed,
            },
            mergeAt: Date.now() + GAME_RULES.mergeDelayMs,
          });
        }
        player.cells = player.cells.filter(
          (candidate) => candidate.id !== cell.id,
        );
        player.cells.push(...fragments);
        world.viruses.delete(virusId);
        break;
      }
    }
  }
}

export {
  applySafeZoneDamage,
  createSafeZoneSnapshot,
  isInsideSafeZone,
  type SafeZoneConfig,
  type SafeZoneSnapshot,
} from "./safe-zone.js";
