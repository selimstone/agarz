export type ReportChatChannel = "general" | "team" | "clan";

export type ReportChatMessage = {
  channel: string;
  senderUserId: string | null;
  senderMembershipNumber: number | null;
  senderName: string;
  message: string;
  sentAt: Date;
  roomId?: string;
  teamId?: string | null;
  clanTag?: string | null;
};

function localDateInZone(at: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(at);
  const part = (type: string) =>
    parts.find((item) => item.type === type)?.value ?? "";
  return part("year") + "-" + part("month") + "-" + part("day");
}

function zonedMidnight(localDate: string, timeZone: string) {
  const [year, month, day] = localDate.split("-").map(Number);
  const targetUtc = Date.UTC(year, month - 1, day);
  let candidate = targetUtc;

  // Resolve the zone offset at the requested local midnight instead of
  // assuming a fixed UTC offset. This also handles future DST rule changes.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(candidate));
    const part = (type: string) =>
      Number(parts.find((item) => item.type === type)?.value ?? 0);
    const representedUtc = Date.UTC(
      part("year"),
      part("month") - 1,
      part("day"),
      part("hour"),
      part("minute"),
      part("second"),
    );
    candidate = targetUtc - (representedUtc - candidate);
  }

  return new Date(candidate);
}

export function getIstanbulDayWindow(at: Date) {
  if (Number.isNaN(at.getTime())) {
    throw new Error("A valid timestamp is required.");
  }

  const timeZone = "Europe/Istanbul";
  const localDate = localDateInZone(at, timeZone);
  const [year, month, day] = localDate.split("-").map(Number);
  const nextLocalDate = new Date(Date.UTC(year, month - 1, day + 1))
    .toISOString()
    .slice(0, 10);

  return {
    localDate,
    start: zonedMidnight(localDate, timeZone),
    end: zonedMidnight(nextLocalDate, timeZone),
  };
}

export function groupChatEvidence<
  T extends {
    channel: string;
    teamId?: string | null;
    clanTag?: string | null;
  },
>(
  rows: T[],
  sharedTeamIds: Iterable<string> = [],
  sharedClanTags: Iterable<string> = [],
) {
  const teamIds = new Set(sharedTeamIds);
  const clanTags = new Set(sharedClanTags);

  return {
    general: rows.filter((row) => row.channel === "general"),
    team: rows.filter(
      (row) => row.channel === "team" && Boolean(row.teamId) && teamIds.has(row.teamId!),
    ),
    clan: rows.filter(
      (row) => row.channel === "clan" && Boolean(row.clanTag) && clanTags.has(row.clanTag!),
    ),
  };
}
