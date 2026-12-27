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
