import assert from "node:assert/strict";
import WebSocket from "ws";

const endpoint = process.env.GAME_SERVER_WS_URL ?? "ws://localhost:4000?room=ffa-1";
const clients = [new WebSocket(endpoint), new WebSocket(endpoint)];
const players = new Set();
const snapshots = [];

function waitFor(condition, timeoutMs = 8_000) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const timer = setInterval(() => {
      if (condition()) {
        clearInterval(timer);
        resolve();
      } else if (Date.now() - started > timeoutMs) {
        clearInterval(timer);
        reject(new Error("Timed out waiting for multiplayer snapshot"));
      }
    }, 50);
  });
}

for (const [index, socket] of clients.entries()) {
  socket.on("message", (raw) => {
    const message = JSON.parse(raw.toString());
    if (message.type === "welcome") {
      players.add(message.playerId);
      socket.send(JSON.stringify({ type: "join", name: `Smoke-${index + 1}` }));
      socket.send(JSON.stringify({ type: "input", sequence: 1, x: 3_000 + index * 100, y: 3_000 }));
    }
    if (message.type === "snapshot") snapshots.push(message);
  });
}

try {
  await Promise.all(clients.map((socket) => new Promise((resolve, reject) => {
    socket.once("open", resolve);
    socket.once("error", reject);
  })));
  await waitFor(() => snapshots.some((snapshot) => snapshot.players.filter((player) => players.has(player.id)).length === 2));
  const sharedSnapshot = snapshots.find((snapshot) => snapshot.players.filter((player) => players.has(player.id)).length === 2);
  assert.ok(sharedSnapshot, "both clients should be visible in the same room snapshot");
  console.log("PASS: two independent WebSocket clients joined the same FFA room.");
} finally {
  for (const socket of clients) socket.close();
}
