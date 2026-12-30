import test from "node:test";
import assert from "node:assert/strict";
import { getIstanbulDayWindow, groupChatEvidence } from "./report-evidence.js";

test("Istanbul day window uses local midnight across UTC date boundaries", () => {
  const window = getIstanbulDayWindow(new Date("2026-12-30T21:15:00.000Z"));

  assert.equal(window.localDate, "2026-12-31");
  assert.equal(window.start.toISOString(), "2026-12-30T21:00:00.000Z");
  assert.equal(window.end.toISOString(), "2026-12-31T21:00:00.000Z");
});

test("Istanbul day window keeps the previous local date before midnight", () => {
  const window = getIstanbulDayWindow(new Date("2026-12-30T20:59:59.000Z"));

  assert.equal(window.localDate, "2026-12-30");
  assert.equal(window.start.toISOString(), "2026-12-29T21:00:00.000Z");
  assert.equal(window.end.toISOString(), "2026-12-30T21:00:00.000Z");
});

test("chat evidence is separated by channel without changing message order", () => {
  const rows = [
    { channel: "general", id: 1 },
    { channel: "team", id: 2 },
    { channel: "clan", id: 3 },
    { channel: "general", id: 4 },
  ];

  const grouped = groupChatEvidence(rows);
  assert.deepEqual(grouped.general.map((row) => row.id), [1, 4]);
  assert.deepEqual(grouped.team.map((row) => row.id), [2]);
  assert.deepEqual(grouped.clan.map((row) => row.id), [3]);
});
