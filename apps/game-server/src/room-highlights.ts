export type RoomWinnerHighlight = {
  playerName: string;
  score: number;
  roomId: string;
  recordTitle?: string | null;
};

export function getRoomWinnerHistory<T extends RoomWinnerHighlight>(
  winners: T[],
  roomId: string,
): { lastWinner: T | null; lastWinners: T[] } {
  const roomWinners = winners.filter((winner) => winner.roomId === roomId);
  return {
    lastWinner: roomWinners[0] ?? null,
    lastWinners: roomWinners,
  };
}
