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

export function getIstanbulDayWindow(at: Date) {
  if (Number.isNaN(at.getTime())) {
    throw new Error("A valid timestamp is required.");
  }

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Istanbul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(at);
  const part = (type: string) =>
    parts.find((item) => item.type === type)?.value ?? "";
  const localDate = part("year") + "-" + part("month") + "-" + part("day");

  // Europe/Istanbul currently uses UTC+03:00 throughout the year.
  const start = new Date(localDate + "T00:00:00+03:00");
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);

  return { localDate, start, end };
}

export function groupChatEvidence<T extends { channel: string }>(rows: T[]) {
  return {
    general: rows.filter((row) => row.channel === "general"),
    team: rows.filter((row) => row.channel === "team"),
    clan: rows.filter((row) => row.channel === "clan"),
  };
}
