export type Vec2 = { x: number; y: number };

export type Cell = {
  id: string;
  ownerId: string;
  position: Vec2;
  mass: number;
  velocity: Vec2;
};

export type Food = {
  id: string;
  position: Vec2;
  mass: number;
  color: string;
};

export type Player = {
  id: string;
  name: string;
  cells: Cell[];
  target: Vec2;
  alive: boolean;
};

export type World = {
  width: number;
  height: number;
  players: Map<string, Player>;
  food: Map<string, Food>;
  tick: number;
};

export const GAME_RULES = {
  worldWidth: 6_000,
  worldHeight: 6_000,
  startMass: 30,
  maxCells: 16,
  minSplitMass: 70,
  ejectMass: 15,
  minEjectMass: 35,
  playerSpeedFactor: 4.2,
  foodMass: 1,
  foodTargetCount: 650,
  virusMass: 100,
} as const;

export function radiusFromMass(mass: number): number {
  return Math.sqrt(Math.max(0, mass) * 100);
}

export function clampToWorld(position: Vec2, radius: number, world: Pick<World, "width" | "height">): Vec2 {
  return {
    x: Math.min(world.width - radius, Math.max(radius, position.x)),
    y: Math.min(world.height - radius, Math.max(radius, position.y)),
  };
}

export function movePlayer(player: Player, deltaMs: number, world: World): void {
  const dt = Math.min(Math.max(deltaMs, 0), 50) / 1000;
  for (const cell of player.cells) {
    const dx = player.target.x - cell.position.x;
    const dy = player.target.y - cell.position.y;
    const distance = Math.hypot(dx, dy);
    if (distance < 1) continue;

    const speed = GAME_RULES.playerSpeedFactor * 100 / Math.pow(Math.max(cell.mass, 1), 0.22);
    const step = Math.min(distance, speed * dt * 60);
    cell.position = clampToWorld({
      x: cell.position.x + (dx / distance) * step + cell.velocity.x * dt,
      y: cell.position.y + (dy / distance) * step + cell.velocity.y * dt,
    }, radiusFromMass(cell.mass), world);
    cell.velocity.x *= Math.pow(0.08, dt);
    cell.velocity.y *= Math.pow(0.08, dt);
  }
}

export function createPlayer(id: string, name: string, position: Vec2): Player {
  return {
    id,
    name: name.slice(0, 24),
    target: position,
    alive: true,
    cells: [{ id: `${id}:0`, ownerId: id, position: { ...position }, mass: GAME_RULES.startMass, velocity: { x: 0, y: 0 } }],
  };
}

export function splitPlayer(player: Player): void {
  if (player.cells.length >= GAME_RULES.maxCells) return;
  const additions: Cell[] = [];
  for (const cell of player.cells) {
    if (player.cells.length + additions.length >= GAME_RULES.maxCells) break;
    if (cell.mass < GAME_RULES.minSplitMass) continue;
    const angle = Math.atan2(player.target.y - cell.position.y, player.target.x - cell.position.x);
    const childMass = cell.mass / 2;
    cell.mass = childMass;
    additions.push({
      id: `${cell.id}:s${Date.now().toString(36)}`,
      ownerId: player.id,
      mass: childMass,
      position: {
        x: cell.position.x + Math.cos(angle) * radiusFromMass(childMass),
        y: cell.position.y + Math.sin(angle) * radiusFromMass(childMass),
      },
      velocity: { x: Math.cos(angle) * 18, y: Math.sin(angle) * 18 },
    });
  }
  player.cells.push(...additions);
}

export function ejectMass(player: Player, createFood: (food: Omit<Food, "id">) => void): void {
  for (const cell of player.cells) {
    if (cell.mass < GAME_RULES.minEjectMass) continue;
    const angle = Math.atan2(player.target.y - cell.position.y, player.target.x - cell.position.x);
    cell.mass -= GAME_RULES.ejectMass;
    createFood({
      position: {
        x: cell.position.x + Math.cos(angle) * (radiusFromMass(cell.mass) + 12),
        y: cell.position.y + Math.sin(angle) * (radiusFromMass(cell.mass) + 12),
      },
      mass: GAME_RULES.ejectMass,
      color: "#f4d35e",
    });
  }
}

export function resolveFoodConsumption(world: World): void {
  for (const player of world.players.values()) {
    for (const cell of player.cells) {
      const cellRadius = radiusFromMass(cell.mass);
      for (const [foodId, food] of world.food) {
        const distance = Math.hypot(cell.position.x - food.position.x, cell.position.y - food.position.y);
        if (distance <= cellRadius) {
          cell.mass += food.mass;
          world.food.delete(foodId);
        }
      }
    }
  }
}


export function resolvePlayerConsumption(world: World): void {
  const players = [...world.players.values()];
  for (const hunter of players) {
    for (const hunterCell of hunter.cells) {
      for (const victim of players) {
        if (victim.id === hunter.id || !victim.alive) continue;
        const remaining: Cell[] = [];
        for (const victimCell of victim.cells) {
          const hunterRadius = radiusFromMass(hunterCell.mass);
          const victimRadius = radiusFromMass(victimCell.mass);
          const distance = Math.hypot(hunterCell.position.x - victimCell.position.x, hunterCell.position.y - victimCell.position.y);
          const canConsume = hunterCell.mass >= victimCell.mass * 1.25 && distance < hunterRadius - victimRadius * 0.35;
          if (canConsume) hunterCell.mass += victimCell.mass;
          else remaining.push(victimCell);
        }
        victim.cells = remaining;
        if (remaining.length === 0) victim.alive = false;
      }
    }
  }
}
