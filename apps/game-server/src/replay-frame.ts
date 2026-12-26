export function normalizeReplayFrameCursor(
  value: number | null | undefined,
): number {
  if (value === null || value === undefined) return 0;
  if (!Number.isSafeInteger(value) || value < 0)
    throw new RangeError(
      "Replay frame cursor must be a non-negative safe integer.",
    );
  return value;
}

export function nextReplayFrameNumber(
  lastFrameNumber: number | null | undefined,
): number {
  const cursor = normalizeReplayFrameCursor(lastFrameNumber);
  if (cursor === Number.MAX_SAFE_INTEGER)
    throw new RangeError("Replay frame number limit has been reached.");
  return cursor + 1;
}
