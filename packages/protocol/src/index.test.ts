import test from "node:test";
import assert from "node:assert/strict";
import { ClientMessageSchema } from "./index.js";

test("accepts bounded movement input", () => {
  assert.equal(
    ClientMessageSchema.safeParse({
      type: "input",
      sequence: 1,
      x: 300,
      y: 400,
    }).success,
    true,
  );
});

test("rejects coordinates outside the configured world and unknown input payloads", () => {
  assert.equal(
    ClientMessageSchema.safeParse({
      type: "input",
      sequence: 1,
      x: 10_001,
      y: 1,
    }).success,
    false,
  );
  assert.equal(
    ClientMessageSchema.safeParse({ type: "admin", action: "ban" }).success,
    false,
  );
});

test("accepts Unicode player names for in-session rename and rejects invalid names", () => {
  assert.equal(
    ClientMessageSchema.safeParse({ type: "rename", name: "Oyuncu 16" })
      .success,
    true,
  );
  assert.equal(
    ClientMessageSchema.safeParse({ type: "rename", name: "Çağrı" }).success,
    true,
  );
  assert.equal(
    ClientMessageSchema.safeParse({ type: "rename", name: "<admin>" }).success,
    false,
  );
  assert.equal(
    ClientMessageSchema.safeParse({ type: "rename", name: "A".repeat(25) })
      .success,
    false,
  );
});
