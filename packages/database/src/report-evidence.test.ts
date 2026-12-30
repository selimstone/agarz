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

test("chat evidence includes one-sided reporter messages from groups shared by both players", () => {
  const rows = [
    { channel: "general", senderUserId: "reporter", id: 1 },
    // Only the reporter wrote in this shared Team and Clan channel.
    { channel: "team", senderUserId: "reporter", teamId: "team-a", id: 2 },
    { channel: "team", senderUserId: "reporter", teamId: "team-b", id: 3 },
    { channel: "clan", senderUserId: "reporter", clanTag: "RED", id: 4 },
    { channel: "clan", senderUserId: "reporter", clanTag: "BLUE", id: 5 },
    { channel: "general", senderUserId: "target", id: 6 },
    // Interleaving players in the same shared room must remain in the snapshot.
    { channel: "general", senderUserId: "third-party", id: 7 },
    { channel: "team", senderUserId: "third-party", teamId: "team-a", id: 8 },
    { channel: "clan", senderUserId: "third-party", clanTag: "RED", id: 9 },
  ];

  // Team/Clan privacy is based on membership fetched at report time, not on
  // whether both people happened to send a message in that channel that day.
  const grouped = groupChatEvidence(rows, ["team-a"], ["RED"]);
  assert.deepEqual(grouped.general.map((row) => row.id), [1, 6, 7]);
  assert.deepEqual(grouped.team.map((row) => row.id), [2, 8]);
  assert.deepEqual(grouped.clan.map((row) => row.id), [4, 9]);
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
