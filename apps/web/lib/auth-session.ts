import type { NextRequest, NextResponse } from "next/server";
import { getSession, revokeSession } from "@agarz/database";

export const SESSION_COOKIE = "agarz_session";

export function isSameOriginRequest(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const configuredOrigins = (
    process.env.ALLOWED_WEB_ORIGINS ??
    process.env.NEXT_PUBLIC_APP_URL ??
    ""
  )
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  if (configuredOrigins.length === 0)
    return process.env.NODE_ENV !== "production";
  try {
    const requestOrigin = new URL(origin).origin;
    return configuredOrigins.some(
      (value) => new URL(value).origin === requestOrigin,
    );
  } catch {
    return false;
  }
}

export async function getRequestUser(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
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
