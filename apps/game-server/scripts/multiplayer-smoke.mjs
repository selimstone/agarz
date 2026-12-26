import assert from "node:assert/strict";
import WebSocket from "ws";

const webBase = process.env.WEB_APP_URL ?? "http://localhost:3000";
const socketBase = process.env.GAME_SERVER_WS_URL ?? "ws://localhost:4000";
const players = new Set();
const snapshots = [];
const playerEvents = [[], []];
const observerEvents = [];
const clients = [];

async function getTicket(name, mode = "player") {
  const response = await fetch(`${webBase}/api/game-ticket`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name, room: "ffa-1", mode }),
  });
  assert.equal(
    response.status,
    200,
    `${mode} ticket API should issue a guest ticket`,
  );
  const data = await response.json();
  assert.equal(typeof data.ticket, "string");
  return data.ticket;
}

function waitFor(
  condition,
  timeoutMs = 8_000,
  message = "Timed out waiting for multiplayer event",
) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const timer = setInterval(() => {
      if (condition()) {
        clearInterval(timer);
        resolve();
      } else if (Date.now() - started > timeoutMs) {
        clearInterval(timer);
        reject(new Error(message));
      }
    }, 50);
  });
}

function connect(ticket, onMessage) {
  const socket = new WebSocket(`${socketBase}?room=ffa-1`);
  clients.push(socket);
  socket.once("open", () =>
    socket.send(JSON.stringify({ type: "auth", ticket })),
  );
  socket.on("message", (raw) => {
    try {
      onMessage(JSON.parse(raw.toString()), socket);
    } catch (error) {
      console.error("Invalid WebSocket message", error);
    }
  });
  return socket;
}

try {
  const tickets = await Promise.all([
    getTicket("Smoke-One"),
    getTicket("Smoke-Two"),
  ]);

  for (let index = 0; index < tickets.length; index += 1) {
    connect(tickets[index], (message, socket) => {
      playerEvents[index].push(message);
      if (message.type === "welcome") {
        assert.equal(message.mode, "player");
        players.add(message.playerId);
        socket.send(
          JSON.stringify({
            type: "input",
            sequence: 1,
            x: 3_000 + (index + 1) * 120,
            y: 3_000,
          }),
        );
      }
      if (message.type === "snapshot") snapshots.push(message);
    });
  }

  await waitFor(
    () =>
      snapshots.some(
        (snapshot) =>
          snapshot.players.filter((player) => players.has(player.id)).length ===
          2,
      ),
    8_000,
    "Both players did not appear in a shared room snapshot",
  );
  assert.ok(snapshots.length > 0);
  console.log(
    "PASS: two independently ticketed WebSocket players share an FFA room.",
  );

  const chatText = "AGARZ multiplayer smoke chat";
  clients[0].send(
    JSON.stringify({ type: "chat", channel: "everyone", message: chatText }),
  );
  await waitFor(
    () =>
      playerEvents[1].some(
        (message) => message.type === "chat" && message.message === chatText,
      ),
    5_000,
    "The second player did not receive the room chat event",
  );
  console.log("PASS: room chat is delivered to the second player.");

  const observerTicket = await getTicket("Smoke-Observer", "observer");
  const observer = connect(observerTicket, (message) =>
    observerEvents.push(message),
  );
  await waitFor(
    () =>
      observerEvents.some(
        (message) => message.type === "welcome" && message.mode === "observer",
      ),
    5_000,
    "Observer did not receive a read-only welcome",
  );
  await waitFor(
    () => observerEvents.some((message) => message.type === "snapshot"),
    5_000,
    "Observer did not receive room snapshots",
  );
  observer.send(
    JSON.stringify({
      type: "input",
      sequence: 1,
      x: 3_000,
      y: 3_000,
    }),
  );
  await waitFor(
    () =>
      observerEvents.some((message) => message.type === "observer:read-only"),
    3_000,
    "Observer input was not rejected as read-only",
  );
  console.log("PASS: observer receives snapshots and cannot control a player.");

  const replayAttempt = connect(tickets[0], () => undefined);
  const close = await new Promise((resolve, reject) => {
    replayAttempt.once("close", (code, reason) =>
      resolve({ code, reason: reason.toString() }),
    );
    replayAttempt.once("error", reject);
    setTimeout(
      () => reject(new Error("Reused ticket connection did not close")),
      5_000,
    ).unref();
  });
  assert.equal(close.code, 1008, "a consumed ticket must be rejected");
  console.log("PASS: a consumed game ticket cannot be replayed.");
} finally {
  for (const socket of clients) {
    if (
      socket.readyState === WebSocket.OPEN ||
      socket.readyState === WebSocket.CONNECTING
    ) {
      socket.close();
    }
  }
}
