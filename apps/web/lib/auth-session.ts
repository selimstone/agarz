import type { NextRequest, NextResponse } from "next/server";
import { getSession, revokeSession } from "@agarz/database";

export const SESSION_COOKIE = "agarz_session";
export const ADMIN_SESSION_COOKIE = "agarz_admin_session";

export function isSameOriginRequest(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  let requestOrigin: string;
  try {
    requestOrigin = new URL(origin).origin;
    // Same-origin browser requests should work even when an optional
    // ALLOWED_WEB_ORIGINS value is missing or stale in the deployment.
    // Cross-origin requests still need an explicit allowlist entry.
    if (requestOrigin === new URL(request.url).origin) return true;
  } catch {
    return false;
  }

  const configuredOrigins = (
    process.env.ALLOWED_WEB_ORIGINS?.trim() ||
    process.env.NEXT_PUBLIC_APP_URL ||
    ""
  )
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  if (configuredOrigins.length === 0)
    return process.env.NODE_ENV !== "production";

  return configuredOrigins.some((value) => {
    try {
      return new URL(value).origin === requestOrigin;
    } catch {
      return false;
    }
  });
}

export async function getRequestUser(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  return token ? getSession(token) : null;
}

export async function getAdminRequestUser(request: NextRequest) {
  const token = request.cookies.get(ADMIN_SESSION_COOKIE)?.value;
  return token ? getSession(token) : null;
}

export function attachSessionCookie(
  response: NextResponse,
  token: string,
  expiresAt: Date,
): NextResponse {
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
  return response;
}

export function attachAdminSessionCookie(
  response: NextResponse,
  token: string,
  expiresAt: Date,
): NextResponse {
  response.cookies.set(ADMIN_SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
  return response;
}

export async function clearSessionCookie(
  request: NextRequest,
  response: NextResponse,
): Promise<NextResponse> {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (token) await revokeSession(token);
  response.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: new Date(0),
  });
  return response;
}

export async function clearAdminSessionCookie(
  request: NextRequest,
  response: NextResponse,
): Promise<NextResponse> {
  const token = request.cookies.get(ADMIN_SESSION_COOKIE)?.value;
  if (token) await revokeSession(token);
  response.cookies.set(ADMIN_SESSION_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: new Date(0),
  });
  return response;
}

export async function readJsonBody(
  request: NextRequest,
  maxBytes = 4_096,
): Promise<unknown | null> {
  const contentType = request.headers
    .get("content-type")
    ?.split(";")[0]
    ?.trim()
    .toLowerCase();
  if (contentType !== "application/json") return null;

  const advertisedLength = Number(request.headers.get("content-length") ?? "0");
  if (advertisedLength > maxBytes) return null;

  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > maxBytes) return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}
