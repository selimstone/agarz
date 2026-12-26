import test from "node:test";
import assert from "node:assert/strict";
import { ClientMessageSchema } from "@agarz/protocol";
import {
  nextReplayFrameNumber,
  normalizeReplayFrameCursor,
} from "./replay-frame.js";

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

test("replay frame numbering resumes after the last persisted frame", () => {
  assert.equal(normalizeReplayFrameCursor(42), 42);
  assert.equal(normalizeReplayFrameCursor(null), 0);
  assert.equal(nextReplayFrameNumber(42), 43);
  assert.equal(nextReplayFrameNumber(undefined), 1);
  assert.throws(() => normalizeReplayFrameCursor(-1), RangeError);
});

import {
  createAbuseWindow,
  isForwardSequence,
  registerProtocolViolation,
} from "./anti-cheat.js";

test("protocol abuse tracking disconnects repeat offenders within a rolling window", () => {
  let state = createAbuseWindow(1_000);
  const first = registerProtocolViolation(state, 1_100);
  state = first.state;
  assert.equal(first.strikes, 1);
  assert.equal(first.shouldDisconnect, false);

  const second = registerProtocolViolation(state, 2_000);
  state = second.state;
  assert.equal(second.shouldDisconnect, false);

  const third = registerProtocolViolation(state, 3_000);
  assert.equal(third.shouldDisconnect, true);
  assert.equal(third.strikes, 3);
});

test("protocol abuse tracking resets after its window expires", () => {
  const first = registerProtocolViolation(createAbuseWindow(1_000), 1_100);
  const afterExpiry = registerProtocolViolation(first.state, 20_000);
  assert.equal(afterExpiry.strikes, 1);
  assert.equal(afterExpiry.shouldDisconnect, false);
  assert.equal(afterExpiry.state.startedAt, 20_000);
});

test("client movement sequence must be safe, non-negative and strictly increasing", () => {
  assert.equal(isForwardSequence(-1, 0), true);
  assert.equal(isForwardSequence(0, 1), true);
  assert.equal(isForwardSequence(1, 1), false);
  assert.equal(isForwardSequence(2, 1), false);
  assert.equal(isForwardSequence(-1, -1), false);
  assert.equal(isForwardSequence(1, Number.MAX_SAFE_INTEGER + 1), false);
});
