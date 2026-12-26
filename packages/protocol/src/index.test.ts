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

test("rejects out-of-world and unknown input payloads", () => {
  assert.equal(
    ClientMessageSchema.safeParse({ type: "input", sequence: 1, x: 9000, y: 1 })
      .success,
    false,
  );
  assert.equal(
    ClientMessageSchema.safeParse({ type: "admin", action: "ban" }).success,
    false,
  );
});
