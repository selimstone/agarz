import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { WebSocketServer, WebSocket } from "ws";
import { ClientMessageSchema, PROTOCOL_VERSION } from "@agarz/protocol";
import {
  createPlayer,
  ejectMass,
  GAME_RULES,
  movePlayer,
  resolveCellMerging,
  resolveFoodConsumption,
  resolvePlayerConsumption,
  resolveVirusCollisions,
  splitPlayer,
  type Food,
  type Player,
  type Vec2,
  type Virus,
  type World,
} from "@agarz/game-core";

const port = Number(process.env.GAME_SERVER_PORT ?? 4000);
const allowedOrigins = new Set((process.env.ALLOWED_WEB_ORIGINS ?? "http://localhost:3000").split(","));
const world: World = {
  width: GAME_RULES.worldWidth,
  height: GAME_RULES.worldHeight,
  players: new Map(),
  food: new Map(),
  viruses: new Map(),
  tick: 0,
};

const randomPosition = (): Vec2 => ({
  x: Math.random() * world.width,
  y: Math.random() * world.height,
});

function addFood(food: Omit<Food, "id">): void {
  const id = randomUUID();
  world.food.set(id, { ...food, id });
}

function addVirus(virus: Omit<Virus, "id">): void {
  const id = randomUUID();
  world.viruses?.set(id, { ...virus, id });
}

for (let i = 0; i < GAME_RULES.virusTargetCount; i += 1) {
  addVirus({ position: randomPosition(), mass: GAME_RULES.virusMass });
}

for (let i = 0; i < GAME_RULES.foodTargetCount; i += 1) {
  addFood({ position: randomPosition(), mass: GAME_RULES.foodMass, color: ["#f7b267", "#70c1b3", "#b2dbbf", "#f79d84"][i % 4]! });
}

const sockets = new Map<string, WebSocket>();

function send(socket: WebSocket, payload: unknown): void {
  if (socket.readyState === WebSocket.OPEN && socket.bufferedAmount < 1_000_000) {
    socket.send(JSON.stringify(payload));
  }
}

const server = createServer((request, response) => {
  if (request.url === "/health") {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ status: "ok", players: world.players.size, tick: world.tick }));
    return;
  }
  response.writeHead(404);
  response.end();
});

const wss = new WebSocketServer({
  server,
  maxPayload: 2_048,
  verifyClient: ({ origin }, done) => {
    if (!origin || allowedOrigins.has(origin)) done(true);
    else done(false, 403, "Origin not allowed");
  },
});

wss.on("connection", (socket) => {
  const id = randomUUID();
  const position = randomPosition();
  const player = createPlayer(id, `Guest-${id.slice(0, 5)}`, position);
  world.players.set(id, player);
  sockets.set(id, socket);
  send(socket, { type: "welcome", playerId: id, protocolVersion: PROTOCOL_VERSION, world: { width: world.width, height: world.height }, tickRate: 30 });

  let windowStartedAt = Date.now();
  let messageCount = 0;
  let lastSplitAt = 0;
  let lastEjectAt = 0;
  let lastSequence = -1;

  socket.on("message", (raw) => {
    if (raw.toString().length > 1_024) return;
    const now = Date.now();
    if (now - windowStartedAt >= 1_000) {
      windowStartedAt = now;
      messageCount = 0;
    }
    messageCount += 1;
    if (messageCount > 40) return;

    let parsed: unknown;
    try { parsed = JSON.parse(raw.toString()); } catch { return; }
    const result = ClientMessageSchema.safeParse(parsed);
    if (!result.success) return;
    const data = result.data;

    if (data.type === "join") {
      player.name = data.name;
    } else if (data.type === "input") {
      if (data.sequence <= lastSequence) return;
      lastSequence = data.sequence;
      player.target = { x: data.x, y: data.y };
    } else if (data.type === "split") {
      if (now - lastSplitAt < 180) return;
      lastSplitAt = now;
      splitPlayer(player);
    } else if (data.type === "eject") {
      if (now - lastEjectAt < 70) return;
      lastEjectAt = now;
      ejectMass(player, addFood);
    } else if (data.type === "ping") {
      send(socket, { type: "pong", sentAt: data.sentAt, serverTime: now });
    }
  });

  socket.on("close", () => {
    world.players.delete(id);
    sockets.delete(id);
  });
  socket.on("error", () => {
    world.players.delete(id);
    sockets.delete(id);
  });
});

const tickMs = 1_000 / 30;
let previous = performance.now();
setInterval(() => {
  const now = performance.now();
  const delta = Math.min(now - previous, 50);
  previous = now;
  world.tick += 1;

  for (const player of world.players.values()) {
    if (!player.alive && player.deadAt && Date.now() - player.deadAt >= 2_500) {
      const spawn = randomPosition();
      const respawned = createPlayer(player.id, player.name, spawn);
      player.cells = respawned.cells;
      player.target = spawn;
      player.alive = true;
      player.deadAt = undefined;
    }
    if (!player.alive) continue;
    movePlayer(player, delta, world);
    resolveCellMerging(player);
  }
  resolveFoodConsumption(world);
  resolvePlayerConsumption(world);
  resolveVirusCollisions(world);

  while ((world.viruses?.size ?? 0) < GAME_RULES.virusTargetCount) {
    addVirus({ position: randomPosition(), mass: GAME_RULES.virusMass });
  }
  while (world.food.size < GAME_RULES.foodTargetCount) {
    addFood({ position: randomPosition(), mass: GAME_RULES.foodMass, color: "#70c1b3" });
  }

  if (world.tick % 2 !== 0) return;

  const snapshot = {
    type: "snapshot",
    tick: world.tick,
    players: [...world.players.values()].map((player: Player) => ({
      id: player.id,
      name: player.name,
      cells: player.cells.map((cell) => ({ id: cell.id, x: cell.position.x, y: cell.position.y, mass: cell.mass })),
    })),
    food: [...world.food.values()].map((food) => ({ id: food.id, x: food.position.x, y: food.position.y, color: food.color })),
    viruses: [...(world.viruses?.values() ?? [])].map((virus) => ({ id: virus.id, x: virus.position.x, y: virus.position.y, mass: virus.mass })),
  };
  for (const socket of sockets.values()) send(socket, snapshot);
}, tickMs);

server.listen(port, () => {
  process.stdout.write(`AGARZ game server listening on :${port}\n`);
});

function shutdown(): void {
  for (const socket of sockets.values()) socket.close(1001, "Server shutting down");
  server.close(() => process.exit(0));
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
