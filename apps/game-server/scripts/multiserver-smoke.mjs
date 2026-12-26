import assert from "node:assert/strict";
import WebSocket from "ws";

const webBase = process.env.WEB_APP_URL ?? "http://localhost:3000";
const serverUrls = {
  "ffa-1": process.env.GAME_SERVER_A_WS_URL ?? "ws://127.0.0.1:4000",
  "ffa-2": process.env.GAME_SERVER_A_WS_URL ?? "ws://127.0.0.1:4000",
  "ffa-3": process.env.GAME_SERVER_B_WS_URL ?? "ws://127.0.0.1:4001",
  "ffa-4": process.env.GAME_SERVER_B_WS_URL ?? "ws://127.0.0.1:4001",
  "ffa-5": process.env.GAME_SERVER_B_WS_URL ?? "ws://127.0.0.1:4001",
};

async function health(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(5_000) });
  const data = await response.json().catch(() => null);
  assert.equal(response.ok, true, "Each game-server instance must be healthy.");
  assert.equal(data?.status, "ok");
  return data;
}

async function ticket(room, name) {
  const response = await fetch(webBase + "/api/game-ticket", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name, room }),
  });
  const data = await response.json().catch(() => null);
  assert.equal(response.status, 200, "Ticket API must issue a " + room + " ticket.");
  assert.equal(typeof data?.ticket, "string");
  assert.equal(typeof data?.gameServerUrl, "string");
  assert.ok(data?.roomId, "Ticket response must include the resolved room ID.");
  return data;
}

async function connect(data) {
  const url = new URL(data.gameServerUrl);
  url.searchParams.set("room", data.roomId);
  const socket = new WebSocket(url.toString());

  try {
    return await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        socket.terminate();
        reject(new Error("Timed out waiting for the selected server welcome."));
      }, 8_000);

      socket.once("open", () => {
        socket.send(JSON.stringify({ type: "auth", ticket: data.ticket }));
      });
      socket.on("message", (raw) => {
        let message;
        try {
          message = JSON.parse(raw.toString());
        } catch {
          clearTimeout(timeout);
          reject(new Error("Game server returned invalid JSON."));
          return;
        }
        if (message.type === "welcome") {
          clearTimeout(timeout);
          resolve({ socket, message });
        } else if (message.type === "error") {
          clearTimeout(timeout);
          reject(new Error(String(message.message ?? "Game server rejected ticket.")));
        }
      });
      socket.once("error", (error) => {
        clearTimeout(timeout);
        reject(error);
      });
      socket.once("close", (code, reason) => {
        clearTimeout(timeout);
        if (code !== 1000) {
          reject(new Error("Socket closed before welcome: " + code + " " + reason.toString()));
        }
      });
    });
  } catch (error) {
    socket.terminate();
    throw error;
  }
}

const sockets = [];
try {
  const [serverA, serverB] = await Promise.all([
    health("http://127.0.0.1:4000/health"),
    health("http://127.0.0.1:4001/health"),
  ]);

  assert.equal(serverA.instanceId, "ci-game-server-a");
  assert.equal(serverA.region, "ci-west");
  assert.equal(serverB.instanceId, "ci-game-server-b");
  assert.equal(serverB.region, "ci-east");
  assert.ok(serverA.availableRooms.includes("ffa-1"));
  assert.ok(!serverA.availableRooms.includes("ffa-3"));
  assert.ok(serverB.availableRooms.includes("ffa-3"));
  assert.ok(!serverB.availableRooms.includes("ffa-1"));

  const manual = await ticket("ffa-3", "Fleet-Manual");
  assert.equal(manual.roomId, "ffa-3");
  assert.equal(
    new URL(manual.gameServerUrl).origin,
    new URL(serverUrls["ffa-3"]).origin,
  );

  const automatic = await ticket("auto", "Fleet-Auto");
  assert.ok(Object.hasOwn(serverUrls, automatic.roomId));
  assert.equal(
    new URL(automatic.gameServerUrl).origin,
    new URL(serverUrls[automatic.roomId]).origin,
  );

  const [manualConnection, automaticConnection] = await Promise.all([
    connect(manual),
    connect(automatic),
  ]);
  sockets.push(manualConnection.socket, automaticConnection.socket);

  assert.equal(manualConnection.message.mode, "player");
  assert.equal(automaticConnection.message.mode, "player");

  console.log(
    "PASS: two Redis-leased game-server instances advertise distinct regions and room ownership.",
  );
  console.log(
    "PASS: manual room ffa-3 and automatic matchmaking tickets are routed to their owning WebSocket instances.",
  );
} finally {
  for (const socket of sockets) {
    if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) {
      socket.close(1000, "multiserver-smoke-complete");
    }
  }
}
