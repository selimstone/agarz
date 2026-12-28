import { getRoomWinnerHistory } from "./room-highlights.js";
import test from "node:test";
import assert from "node:assert/strict";
import { ClientMessageSchema } from "@agarz/protocol";

test("server protocol accepts bounded movement and rejects invalid sequences", () => {
  assert.equal(
    ClientMessageSchema.safeParse({ type: "input", sequence: 0, x: 10, y: 20 })
      .success,
    true,
  );
  assert.equal(
    ClientMessageSchema.safeParse({ type: "input", sequence: -1, x: 10, y: 20 })
      .success,
    false,
  );
  assert.equal(
    ClientMessageSchema.safeParse({
      type: "input",
      sequence: 1,
      x: 9000,
      y: 20,
    }).success,
    true,
  );
  assert.equal(
    ClientMessageSchema.safeParse({
      type: "input",
      sequence: 1,
      x: 10_001,
      y: 20,
    }).success,
    false,
  );
});

test("client can request only a bounded in-session display-name change", () => {
  assert.equal(
    ClientMessageSchema.safeParse({ type: "rename", name: "Oyuncu 16" })
      .success,
    true,
  );
  assert.equal(
    ClientMessageSchema.safeParse({ type: "rename", name: "A".repeat(25) })
      .success,
    false,
  );
  assert.equal(
    ClientMessageSchema.safeParse({ type: "rename", name: "<admin>" }).success,
    false,
  );
});

test("client cannot rename or grant itself elevated privileges", () => {
  assert.equal(
    ClientMessageSchema.safeParse({ type: "join", name: "Spoofed" }).success,
    false,
  );
  assert.equal(
    ClientMessageSchema.safeParse({ type: "admin", action: "ban" }).success,
    false,
  );
});

test("server validates Gold boost tiers and rejects arbitrary client economy amounts", () => {
  assert.equal(
    ClientMessageSchema.safeParse({ type: "goldBoost", tier: "small" }).success,
    true,
  );
  assert.equal(
    ClientMessageSchema.safeParse({ type: "goldBoost", tier: "large" }).success,
    true,
  );
  assert.equal(
    ClientMessageSchema.safeParse({ type: "goldBoost", amount: 999_999 })
      .success,
    false,
  );
});

test("FFA last winner and history are scoped to the current room", () => {
  const globalWinnerHistory = [
    { playerName: "Room 3 winner", score: 90, roomId: "ffa-3" },
    { playerName: "Room 1 winner", score: 80, roomId: "ffa-1" },
    { playerName: "Older room 1 winner", score: 70, roomId: "ffa-1" },
    { playerName: "Room 2 winner", score: 60, roomId: "ffa-2" },
  ];

  const roomOne = getRoomWinnerHistory(globalWinnerHistory, "ffa-1");
  assert.equal(roomOne.lastWinner?.playerName, "Room 1 winner");
  assert.deepEqual(
    roomOne.lastWinners.map((winner) => winner.playerName),
    ["Room 1 winner", "Older room 1 winner"],
  );

  const roomFour = getRoomWinnerHistory(globalWinnerHistory, "ffa-4");
  assert.equal(roomFour.lastWinner, null);
  assert.deepEqual(roomFour.lastWinners, []);
});
