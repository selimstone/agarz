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

test("chat evidence is separated and private channels are limited to shared groups", () => {
  const rows = [
    { channel: "general", senderUserId: "reporter", id: 1 },
    { channel: "team", senderUserId: "reporter", teamId: "team-a", id: 2 },
    { channel: "team", senderUserId: "target", teamId: "team-a", id: 3 },
    { channel: "team", senderUserId: "target", teamId: "team-b", id: 4 },
    { channel: "clan", senderUserId: "reporter", clanTag: "RED", id: 5 },
    { channel: "clan", senderUserId: "target", clanTag: "RED", id: 6 },
    { channel: "clan", senderUserId: "target", clanTag: "BLUE", id: 7 },
    { channel: "general", senderUserId: "target", id: 8 },
  ];

  const grouped = groupChatEvidence(rows, "reporter", "target");
  assert.deepEqual(grouped.general.map((row) => row.id), [1, 8]);
  assert.deepEqual(grouped.team.map((row) => row.id), [2, 3]);
  assert.deepEqual(grouped.clan.map((row) => row.id), [5, 6]);
});
