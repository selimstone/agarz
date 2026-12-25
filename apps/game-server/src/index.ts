import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { WebSocketServer, WebSocket } from "ws";
import {
  createPlayer,
  ejectMass,
  GAME_RULES,
  movePlayer,
  resolveFoodConsumption,
  splitPlayer,
  type Food,
  type Player,
  type Vec2,
  type World,
} from "@agarz/game-core";

const port = Number(process.env.GAME_SERVER_PORT ?? 4000);
const allowedOrigins = new Set((process.env.ALLOWED_WEB_ORIGINS ?? "http://localhost:3000").split(","));
const world: World = {
  width: GAME_RULES.worldWidth,
  height: GAME_RULES.worldHeight,
  players: new Map(),
  food: new Map(),
  tick: 0,
};

const randomPosition = (): Vec2 => ({
  x: Math.random() * world.width,
  y: Math.random() * world.height,
});

function addFood(food: Omit<Food, "id">): void {
  world.food.set(randomUUID(), { ...food, id: randomUUID() });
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
  send(socket, { type: "welcome", playerId: id, world: { width: world.width, height: world.height }, tickRate: 30 });

  socket.on("message", (raw) => {
    if (raw.length > 1_024) return;
    let message: unknown;
    try { message = JSON.parse(raw.toString()); } catch { return; }
    if (!message || typeof message !== "object") return;
    const data = message as Record<string, unknown>;

    if (data.type === "input" && typeof data.x === "number" && typeof data.y === "number") {
      if (!Number.isFinite(data.x) || !Number.isFinite(data.y)) return;
      player.target = {
        x: Math.max(0, Math.min(world.width, data.x)),
        y: Math.max(0, Math.min(world.height, data.y)),
      };
    } else if (data.type === "split") {
      splitPlayer(player);
    } else if (data.type === "eject") {
      ejectMass(player, addFood);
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

  for (const player of world.players.values()) movePlayer(player, delta, world);
  resolveFoodConsumption(world);

  while (world.food.size < GAME_RULES.foodTargetCount) {
    addFood({ position: randomPosition(), mass: GAME_RULES.foodMass, color: "#70c1b3" });
  }

  const snapshot = {
    type: "snapshot",
    tick: world.tick,
    players: [...world.players.values()].map((player: Player) => ({
      id: player.id,
      name: player.name,
      cells: player.cells.map((cell) => ({ id: cell.id, x: cell.position.x, y: cell.position.y, mass: cell.mass })),
    })),
    food: [...world.food.values()].map((food) => ({ id: food.id, x: food.position.x, y: food.position.y, color: food.color })),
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
