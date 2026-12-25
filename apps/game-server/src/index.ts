import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { WebSocket, WebSocketServer } from "ws";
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
const maxPlayersPerRoom = 100;
const configuredRooms = new Set(["ffa-1", "ffa-2", "ffa-3", "ffa-4", "ffa-5"]);

type RoomState = {
  id: string;
  world: World;
  sockets: Map<string, WebSocket>;
};

const rooms = new Map<string, RoomState>();

function randomPosition(world: World): Vec2 {
  return { x: Math.random() * world.width, y: Math.random() * world.height };
}

function addFood(room: RoomState, food: Omit<Food, "id">): void {
  const id = randomUUID();
  room.world.food.set(id, { ...food, id });
}

function addVirus(room: RoomState, virus: Omit<Virus, "id">): void {
  const id = randomUUID();
  room.world.viruses?.set(id, { ...virus, id });
}

function createRoom(id: string): RoomState {
  const world: World = {
    width: GAME_RULES.worldWidth,
    height: GAME_RULES.worldHeight,
    players: new Map(),
    food: new Map(),
    viruses: new Map(),
    tick: 0,
  };
  const room: RoomState = { id, world, sockets: new Map() };

  for (let i = 0; i < GAME_RULES.foodTargetCount; i += 1) {
    addFood(room, {
      position: randomPosition(world),
      mass: GAME_RULES.foodMass,
      color: ["#f7b267", "#70c1b3", "#b2dbbf", "#f79d84"][i % 4]!,
    });
  }
  for (let i = 0; i < GAME_RULES.virusTargetCount; i += 1) {
    addVirus(room, { position: randomPosition(world), mass: GAME_RULES.virusMass });
  }
  return room;
}

function getRoom(id: string): RoomState {
  const existing = rooms.get(id);
  if (existing) return existing;
  const created = createRoom(id);
  rooms.set(id, created);
  return created;
}

function send(socket: WebSocket, payload: unknown): void {
  if (socket.readyState === WebSocket.OPEN && socket.bufferedAmount < 1_000_000) {
    socket.send(JSON.stringify(payload));
  }
}

const server = createServer((request, response) => {
  if (request.url === "/health") {
    const playerCount = [...rooms.values()].reduce((total, room) => total + room.world.players.size, 0);
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ status: "ok", rooms: rooms.size, players: playerCount }));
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

wss.on("connection", (socket, request) => {
  const requestUrl = new URL(request.url ?? "/", "http://localhost");
  const roomId = requestUrl.searchParams.get("room") ?? "ffa-1";
  if (!configuredRooms.has(roomId)) {
    socket.close(1008, "Invalid room");
    return;
  }

  const room = getRoom(roomId);
  const world = room.world;
  if (world.players.size >= maxPlayersPerRoom) {
    socket.close(1013, "Room is full");
    return;
  }

  const id = randomUUID();
  const spawn = randomPosition(world);
  const player = createPlayer(id, `Guest-${id.slice(0, 5)}`, spawn);
  world.players.set(id, player);
  room.sockets.set(id, socket);
  send(socket, {
    type: "welcome",
    playerId: id,
    roomId,
    protocolVersion: PROTOCOL_VERSION,
    world: { width: world.width, height: world.height },
    tickRate: 30,
  });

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
      ejectMass(player, (food) => addFood(room, food));
    } else if (data.type === "ping") {
      send(socket, { type: "pong", sentAt: data.sentAt, serverTime: now });
    }
  });

  const removePlayer = () => {
    world.players.delete(id);
    room.sockets.delete(id);
  };
  socket.on("close", removePlayer);
  socket.on("error", removePlayer);
});

const tickMs = 1_000 / 30;
let previous = performance.now();
setInterval(() => {
  const now = performance.now();
  const delta = Math.min(now - previous, 50);
  previous = now;

  for (const room of rooms.values()) {
    const world = room.world;
    world.tick += 1;

    for (const player of world.players.values()) {
      if (!player.alive && player.deadAt && Date.now() - player.deadAt >= 2_500) {
        const spawn = randomPosition(world);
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

    while (world.food.size < GAME_RULES.foodTargetCount) {
      addFood(room, { position: randomPosition(world), mass: GAME_RULES.foodMass, color: "#70c1b3" });
    }
    while ((world.viruses?.size ?? 0) < GAME_RULES.virusTargetCount) {
      addVirus(room, { position: randomPosition(world), mass: GAME_RULES.virusMass });
    }

    if (world.tick % 2 !== 0) continue;
    const snapshot = {
      type: "snapshot",
      tick: world.tick,
      roomId: room.id,
      players: [...world.players.values()].map((current: Player) => ({
        id: current.id,
        name: current.name,
        cells: current.cells.map((cell) => ({
          id: cell.id,
          x: cell.position.x,
          y: cell.position.y,
          mass: cell.mass,
        })),
      })),
      food: [...world.food.values()].map((food) => ({
        id: food.id,
        x: food.position.x,
        y: food.position.y,
        color: food.color,
      })),
      viruses: [...(world.viruses?.values() ?? [])].map((virus) => ({
        id: virus.id,
        x: virus.position.x,
        y: virus.position.y,
        mass: virus.mass,
      })),
    };
    for (const socket of room.sockets.values()) send(socket, snapshot);
  }
}, tickMs);

server.listen(port, () => {
  process.stdout.write(`AGARZ game server listening on :${port}\n`);
});

function shutdown(): void {
  for (const room of rooms.values()) {
    for (const socket of room.sockets.values()) socket.close(1001, "Server shutting down");
  }
  server.close(() => process.exit(0));
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
