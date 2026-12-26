export type AbuseWindow = {
  startedAt: number;
  strikes: number;
};

export function createAbuseWindow(now = Date.now()): AbuseWindow {
  return { startedAt: now, strikes: 0 };
}

export function registerProtocolViolation(
  current: AbuseWindow,
  now = Date.now(),
  threshold = 3,
  windowMs = 15_000,
): { state: AbuseWindow; strikes: number; shouldDisconnect: boolean } {
  if (
    !Number.isFinite(now) ||
    !Number.isSafeInteger(threshold) ||
    threshold < 1 ||
    !Number.isSafeInteger(windowMs) ||
    windowMs < 1_000
  ) {
    throw new RangeError("Invalid protocol-abuse window configuration.");
  }

  const expired = now < current.startedAt || now - current.startedAt >= windowMs;
  const next = {
    startedAt: expired ? now : current.startedAt,
    strikes: (expired ? 0 : current.strikes) + 1,
  };
  return {
    state: next,
    strikes: next.strikes,
    shouldDisconnect: next.strikes >= threshold,
  };
}

export function isForwardSequence(previous: number, incoming: number): boolean {
  return (
    Number.isSafeInteger(incoming) &&
    incoming >= 0 &&
    incoming > previous
  );
}
