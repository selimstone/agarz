import assert from "node:assert/strict";
import WebSocket from "ws";

const webBase = process.env.WEB_APP_URL ?? "http://localhost:3000";
const socketBase = process.env.GAME_SERVER_WS_URL ?? "ws://localhost:4000";
const players = new Set();
const snapshots = [];
const clients = [];

async function getTicket(name) {
  const response = await fetch(`${webBase}/api/game-ticket`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name, room: "ffa-1" }),
  });
  assert.equal(response.status, 200, "ticket API should issue a guest ticket");
  const data = await response.json();
  assert.equal(typeof data.ticket, "string");
  return data.ticket;
}

function waitFor(condition, timeoutMs = 8_000) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const timer = setInterval(() => {
      if (condition()) {
        clearInterval(timer);
        resolve();
      } else if (Date.now() - started > timeoutMs) {
        clearInterval(timer);
        reject(new Error("Timed out waiting for shared multiplayer snapshot"));
      }
    }, 50);
  });
}

try {
  const tickets = await Promise.all([getTicket("Smoke-One"), getTicket("Smoke-Two")]);
  for (const ticket of tickets) {
    const socket = new WebSocket(`${socketBase}?room=ffa-1`);
    clients.push(socket);
    socket.once("open", () => socket.send(JSON.stringify({ type: "auth", ticket })));
    socket.on("message", (raw) => {
      const message = JSON.parse(raw.toString());
      if (message.type === "welcome") {
        players.add(message.playerId);
        socket.send(JSON.stringify({
          type: "input",
          sequence: 1,
          x: 3_000 + players.size * 120,
          y: 3_000,
        }));
      }
      if (message.type === "snapshot") snapshots.push(message);
    });
  }

  await Promise.all(clients.map((socket) => new Promise((resolve, reject) => {
    socket.once("open", resolve);
    socket.once("error", reject);
  })));

  await waitFor(() => snapshots.some((snapshot) =>
    snapshot.players.filter((player) => players.has(player.id)).length === 2
  ));
  const shared = snapshots.find((snapshot) =>
    snapshot.players.filter((player) => players.has(player.id)).length === 2
  );
  assert.ok(shared, "both players should appear in one room snapshot");
  console.log("PASS: two independently ticketed WebSocket players share an FFA room.");
} finally {
  for (const socket of clients) socket.close();
}
