export type GameServerAdminResult<T = unknown> = {
  url: string;
  ok: boolean;
  status: number;
  data: T | null;
  error?: string;
};

export function getGameServerAdminUrls(): string[] {
  const configured = (
    process.env.GAME_SERVER_ADMIN_URLS ??
    process.env.GAME_SERVER_HEALTH_URLS ??
    ""
  )
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  const values =
    configured.length > 0
      ? configured
      : process.env.GAME_SERVER_ADMIN_URL
        ? [process.env.GAME_SERVER_ADMIN_URL]
        : process.env.GAME_SERVER_HEALTH_URL
          ? [process.env.GAME_SERVER_HEALTH_URL]
          : process.env.GAME_SERVER_PUBLIC_URL
            ? [process.env.GAME_SERVER_PUBLIC_URL]
            : [];

  return [...new Set(values.map(normalizeAdminBaseUrl).filter(Boolean))];
}

function normalizeAdminBaseUrl(value: string): string {
  try {
    const url = new URL(value);
    if (url.protocol === "ws:") url.protocol = "http:";
    if (url.protocol === "wss:") url.protocol = "https:";
    if (url.protocol !== "http:" && url.protocol !== "https:") return "";
    url.pathname = "";
    url.search = "";
    url.hash = "";
    return url.toString().replace(/\/$/, "");
  } catch {
    return "";
  }
}

export function hasGameServerAdminToken(): boolean {
  const token = process.env.GAME_SERVER_ADMIN_TOKEN;
  return Boolean(token && token.length >= 32);
}

export async function callGameServerAdmin<T = unknown>(
  url: string,
  pathname: string,
  options: {
    method?: "GET" | "POST";
    body?: Record<string, unknown>;
    timeoutMs?: number;
  } = {},
): Promise<GameServerAdminResult<T>> {
  const token = process.env.GAME_SERVER_ADMIN_TOKEN;
  if (!token || token.length < 32) {
    return {
      url,
      ok: false,
      status: 503,
      data: null,
      error: "GAME_SERVER_ADMIN_TOKEN sunucuda yapılandırılmamış.",
    };
  }

  try {
    const response = await fetch(url + pathname, {
      method: options.method ?? "GET",
      headers: {
        "x-agarz-admin-token": token,
        ...(options.body ? { "Content-Type": "application/json" } : {}),
      },
      ...(options.body ? { body: JSON.stringify(options.body) } : {}),
      cache: "no-store",
      signal: AbortSignal.timeout(options.timeoutMs ?? 4_000),
    });
    const data = (await response.json().catch(() => null)) as T | null;
    return {
      url,
      ok: response.ok,
      status: response.status,
      data,
      ...(!response.ok
        ? {
            error:
              data &&
              typeof data === "object" &&
              "error" in data &&
              typeof (data as { error?: unknown }).error === "string"
                ? (data as { error: string }).error
                : "Game server request failed.",
          }
        : {}),
    };
  } catch (error) {
    return {
      url,
      ok: false,
      status: 0,
      data: null,
      error:
        error instanceof Error ? error.message : "Game server unreachable.",
    };
  }
}
