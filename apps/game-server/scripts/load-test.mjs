import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { SignJWT } from "jose";
import WebSocket from "ws";

const secret = process.env.GAME_TICKET_SECRET ?? "";
const socketBase = process.env.GAME_SERVER_WS_URL ?? "ws://localhost:4000";
const roomId = process.env.LOAD_TEST_ROOM ?? "ffa-1";
const clientCount = Number.parseInt(process.env.LOAD_TEST_CLIENTS ?? "20", 10);
const rampPerSecond = Number.parseInt(
  process.env.LOAD_TEST_RAMP_PER_SECOND ?? "10",
  10,
);
const durationMs = Number.parseInt(
  process.env.LOAD_TEST_DURATION_MS ?? "15000",
  10,
);

assert.ok(
  new TextEncoder().encode(secret).byteLength >= 32,
  "GAME_TICKET_SECRET must contain at least 32 bytes.",
);
assert.ok(
  /^ffa-[1-5]$/.test(roomId),
  "LOAD_TEST_ROOM must be ffa-1 through ffa-5.",
);
assert.ok(
  Number.isSafeInteger(clientCount) && clientCount >= 1 && clientCount <= 100,
  "LOAD_TEST_CLIENTS must be an integer between 1 and 100.",
);
assert.ok(
  Number.isSafeInteger(rampPerSecond) &&
    rampPerSecond >= 1 &&
    rampPerSecond <= 50,
  "LOAD_TEST_RAMP_PER_SECOND must be between 1 and 50.",
);
assert.ok(
  Number.isSafeInteger(durationMs) &&
    durationMs >= 3_000 &&
    durationMs <= 120_000,
  "LOAD_TEST_DURATION_MS must be between 3000 and 120000.",
);

function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * p) - 1)];
}

async function createGuestTicket(index) {
  return new SignJWT({
    name: "LoadBot-" + String(index + 1).padStart(3, "0"),
    roomId,
    mode: "player",
    guest: true,
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer("agarz-web")
    .setAudience("agarz-game")
    .setSubject(randomUUID())
    .setJti(randomUUID())
    .setIssuedAt()
    .setExpirationTime("90s")
    .sign(new TextEncoder().encode(secret));
}

const sockets = [];
const connectionTimes = [];
const perClientSnapshots = new Map();
const failures = [];
let welcomed = 0;
let snapshotsReceived = 0;
let messagesReceived = 0;

function connect(ticket, index) {
  const url = new URL(socketBase);
  if (url.protocol !== "ws:" && url.protocol !== "wss:") {
    throw new Error("GAME_SERVER_WS_URL must use ws:// or wss://.");
  }
  url.searchParams.set("room", roomId);

  return new Promise((resolve, reject) => {
    const startedAt = performance.now();
    const socket = new WebSocket(url.toString());
    sockets.push(socket);
    let welcomedThisClient = false;
    let sequence = 0;
    let inputTimer;
    let pingTimer;
    const welcomeTimer = setTimeout(() => {
      if (!welcomedThisClient) {
        socket.terminate();
        reject(new Error("Client " + index + " timed out before receiving welcome."));
      }
    }, 10_000);

    const cleanup = () => {
      clearTimeout(welcomeTimer);
      clearInterval(inputTimer);
      clearInterval(pingTimer);
    };

    socket.once("open", () => {
      socket.send(JSON.stringify({ type: "auth", ticket }));
    });

    socket.on("message", (raw) => {
      messagesReceived += 1;
      let message;
      try {
        message = JSON.parse(raw.toString());
      } catch {
        failures.push("Client " + index + " received invalid JSON.");
        return;
      }

      if (message.type === "welcome" && !welcomedThisClient) {
        welcomedThisClient = true;
        clearTimeout(welcomeTimer);
        welcomed += 1;
        connectionTimes.push(performance.now() - startedAt);
        perClientSnapshots.set(index, 0);
        inputTimer = setInterval(() => {
          if (socket.readyState !== WebSocket.OPEN) return;
          sequence += 1;
          const offset = index * 11;
          socket.send(
            JSON.stringify({
              type: "input",
              sequence,
              x: 4_000 + Math.sin(sequence / 9 + offset) * 1_200,
              y: 4_000 + Math.cos(sequence / 11 + offset) * 1_200,
            }),
          );
        }, 200);
        pingTimer = setInterval(() => {
          if (socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({ type: "ping", sentAt: Date.now() }));
          }
        }, 5_000);
        resolve();
      } else if (message.type === "snapshot") {
        snapshotsReceived += 1;
        perClientSnapshots.set(index, (perClientSnapshots.get(index) ?? 0) + 1);
      } else if (message.type === "error") {
        failures.push(
          "Client " + index + ": " + String(message.message ?? "server error"),
        );
      }
    });

    socket.once("error", (error) => {
      cleanup();
      if (!welcomedThisClient) reject(error);
      else failures.push("Client " + index + " socket error: " + error.message);
    });

    socket.once("close", (code, reason) => {
      cleanup();
      if (!welcomedThisClient) {
        reject(
          new Error(
            "Connection closed before welcome (" +
              code +
              " " +
              reason.toString() +
              ")",
          ),
        );
      }
    });
  });
}

try {
  const healthUrl = new URL(
    "/health",
    socketBase.replace(/^ws:/, "http:").replace(/^wss:/, "https:"),
  );
  const healthResponse = await fetch(healthUrl, {
    signal: AbortSignal.timeout(5_000),
  });
  const health = await healthResponse.json().catch(() => null);
  assert.equal(
    healthResponse.ok,
    true,
    "Game server health endpoint must be healthy.",
  );
  assert.equal(health?.status, "ok", "Game server must report status=ok.");
  assert.ok(
    health?.availableRooms?.includes(roomId),
    "Selected room must be configured.",
  );

  const rampDelay = Math.max(0, Math.floor(1_000 / rampPerSecond));
  const connectionPromises = [];
  for (let index = 0; index < clientCount; index += 1) {
    const ticket = await createGuestTicket(index);
    connectionPromises.push(
      connect(ticket, index).catch((error) => {
        failures.push(
          "Client " + index + " failed to connect: " + error.message,
        );
      }),
    );
    if (rampDelay > 0) await sleep(rampDelay);
  }

  await Promise.all(connectionPromises);
  await sleep(durationMs);

  const snapshotCoverage = [...perClientSnapshots.values()].filter(
    (count) => count > 0,
  ).length;
  const currentHealthResponse = await fetch(healthUrl, {
    signal: AbortSignal.timeout(5_000),
  });
  const currentHealth = await currentHealthResponse.json().catch(() => null);

  for (const socket of sockets) {
    if (socket.readyState === WebSocket.OPEN)
      socket.close(1000, "load-test-complete");
  }
  await sleep(300);
  for (const socket of sockets) {
    if (
      socket.readyState === WebSocket.CONNECTING ||
      socket.readyState === WebSocket.OPEN
    ) {
      socket.terminate();
    }
  }

  const p95ConnectMs = percentile(connectionTimes, 0.95);
  const successRate = welcomed / clientCount;
  const report = {
    requestedClients: clientCount,
    welcomedClients: welcomed,
    connectionSuccessRate: Number((successRate * 100).toFixed(1)) + "%",
    snapshotsReceived,
    clientsReceivingSnapshots: snapshotCoverage,
    p95ConnectMs: Number(p95ConnectMs.toFixed(1)),
    totalWebSocketMessages: messagesReceived,
    gameServerStatus: currentHealth?.status ?? "unknown",
    rooms: currentHealth?.rooms ?? null,
    players: currentHealth?.players ?? null,
    runtimeMetrics: currentHealth?.metrics ?? null,
    failures: failures.slice(0, 10),
  };
  console.log(JSON.stringify(report, null, 2));

  assert.ok(
    successRate >= 0.95,
    "At least 95% of load clients must receive a welcome.",
  );
  assert.ok(
    snapshotCoverage >= Math.ceil(welcomed * 0.9),
    "At least 90% of connected clients must receive a snapshot.",
  );
  assert.equal(
    currentHealthResponse.ok,
    true,
    "Game server must remain healthy during the load test.",
  );
  assert.ok(
    failures.length === 0,
    "Load test reported socket or protocol failures.",
  );
  console.log(
    "PASS: WebSocket ramp-up, sustained input, snapshots and health checks completed.",
  );
} catch (error) {
  for (const socket of sockets) {
    if (
      socket.readyState === WebSocket.OPEN ||
      socket.readyState === WebSocket.CONNECTING
    ) {
      socket.terminate();
    }
  }
  console.error(
    "FAIL: " + (error instanceof Error ? error.message : String(error)),
  );
  process.exitCode = 1;
}
