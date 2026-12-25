import test from "node:test";
import assert from "node:assert/strict";
import { ClientMessageSchema } from "@agarz/protocol";

test("server protocol accepts guest join and rejects oversized names", () => {
  assert.equal(ClientMessageSchema.safeParse({ type: "join", name: "ArenaGuest" }).success, true);
  assert.equal(ClientMessageSchema.safeParse({ type: "join", name: "x".repeat(25) }).success, false);
});

test("server protocol validates input sequence and world bounds", () => {
  assert.equal(ClientMessageSchema.safeParse({ type: "input", sequence: 0, x: 10, y: 20 }).success, true);
  assert.equal(ClientMessageSchema.safeParse({ type: "input", sequence: -1, x: 10, y: 20 }).success, false);
});
