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

test("chat evidence includes one-sided messages only from groups shared by both players", () => {
  const rows = [
    { channel: "general", senderUserId: "reporter", id: 1 },
    { channel: "team", senderUserId: "reporter", teamId: "team-a", id: 2 },
    { channel: "team", senderUserId: "target", teamId: "team-a", id: 3 },
    { channel: "team", senderUserId: "reporter", teamId: "team-b", id: 4 },
    { channel: "clan", senderUserId: "reporter", clanTag: "RED", id: 5 },
    { channel: "clan", senderUserId: "target", clanTag: "RED", id: 6 },
    { channel: "clan", senderUserId: "reporter", clanTag: "BLUE", id: 7 },
    { channel: "general", senderUserId: "target", id: 8 },
  ];

  // Group membership comes from team_members / clan_members, not from whether
  // both people happened to send a message in that channel on the report day.
  const grouped = groupChatEvidence(rows, ["team-a"], ["RED"]);
  assert.deepEqual(grouped.general.map((row) => row.id), [1, 8]);
  assert.deepEqual(grouped.team.map((row) => row.id), [2, 3]);
  assert.deepEqual(grouped.clan.map((row) => row.id), [5, 6]);
});

test("private channel messages are not exposed when the players do not share a group", () => {
  const rows = [
    { channel: "team", teamId: "team-a", id: 1 },
    { channel: "clan", clanTag: "RED", id: 2 },
  ];

  const grouped = groupChatEvidence(rows, [], []);
  assert.deepEqual(grouped.team, []);
  assert.deepEqual(grouped.clan, []);
});
