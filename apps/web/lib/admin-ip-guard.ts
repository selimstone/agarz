import { isIP } from "node:net";
import { eq, sql } from "drizzle-orm";
import { db } from "@agarz/database";
import { adminLoginIpControls } from "@agarz/database/schema";
import type { NextRequest } from "next/server";

function normalizeIpCandidate(value: string): string {
  const trimmed = value.trim();
  if (trimmed.startsWith("[") && trimmed.includes("]")) {
    return trimmed.slice(1, trimmed.indexOf("]"));
  }

  const mappedIpv4 = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(trimmed);
  return mappedIpv4?.[1] ?? trimmed;
}

function isPublicClientIp(value: string): boolean {
  const candidate = normalizeIpCandidate(value);
  const version = isIP(candidate);
  if (!version) return false;

  if (version === 4) {
    const [a, b, c] = candidate.split(".").map(Number);

    // Reject loopback, private, link-local, shared, documentation,
    // benchmarking, multicast, and reserved IPv4 ranges.
    return !(
      a === 0 ||
      a === 10 ||
      a === 127 ||
      a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 0 && c === 0) ||
      (a === 192 && b === 0 && c === 2) ||
      (a === 192 && b === 88 && c === 99) ||
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19)) ||
      (a === 198 && b === 51 && c === 100) ||
      (a === 203 && b === 0 && c === 113)
    );
  }

  const normalized = candidate.toLowerCase();
  return !(
    normalized === "::" ||
    normalized === "::1" ||
    normalized.startsWith("fc") ||
    normalized.startsWith("fd") ||
    /^fe[89ab]/.test(normalized) ||
    normalized.startsWith("ff") ||
    normalized.startsWith("2001:db8:")
  );
}

function readSinglePublicIp(value: string | null): string | null {
  if (!value || value.includes(",")) return null;
  const candidate = normalizeIpCandidate(value);
  return isPublicClientIp(candidate) ? candidate.toLowerCase() : null;
}

function readFirstPublicIp(value: string | null): string | null {
  if (!value) return null;
  for (const part of value.split(",")) {
    const candidate = normalizeIpCandidate(part);
    if (isPublicClientIp(candidate)) return candidate.toLowerCase();
  }
  return null;
}

/**
 * Resolves the visitor IP only from a configured, trusted ingress.
 *
 * Vercel sets its own client-IP headers and overwrites X-Forwarded-For.
 * Self-hosted deployments must set ADMIN_TRUSTED_PROXY and ensure the
 * origin cannot be reached while bypassing that trusted proxy.
 */
export function resolveAdminClientIp(request: NextRequest): string | null {
  // A local-only override lets developers exercise IP lockouts from localhost.
  // It is deliberately ignored in production and must never be treated as
  // proof of the caller's real public IP.
  if (process.env.NODE_ENV === "development") {
    const simulatedIp = readSinglePublicIp(
      process.env.ADMIN_DEV_CLIENT_IP ?? null,
    );
    if (simulatedIp) return simulatedIp;
  }

  const configuredProxy = process.env.ADMIN_TRUSTED_PROXY
    ?.trim()
    .toLowerCase();
  const proxyMode =
    configuredProxy || (process.env.VERCEL === "1" ? "vercel" : "none");

  if (proxyMode === "vercel") {
    return (
      readFirstPublicIp(request.headers.get("x-vercel-forwarded-for")) ??
      readSinglePublicIp(request.headers.get("x-real-ip")) ??
      readFirstPublicIp(request.headers.get("x-forwarded-for"))
    );
  }

  if (proxyMode === "cloudflare") {
    return readSinglePublicIp(request.headers.get("cf-connecting-ip"));
  }

  if (proxyMode === "reverse-proxy" || proxyMode === "nginx") {
    // Configure the proxy to overwrite X-Real-IP with the socket peer address.
    return readSinglePublicIp(request.headers.get("x-real-ip"));
  }

  // Never treat arbitrary client-supplied forwarding headers as trustworthy.
  return null;
}

export async function getAdminIpRestriction(ipAddress: string) {
  const [row] = await db
    .select()
    .from(adminLoginIpControls)
    .where(eq(adminLoginIpControls.ipAddress, ipAddress))
    .limit(1);

  if (!row) return null;
  const now = new Date();
  if (row.bannedAt) return { kind: "banned" as const, row };
  if (row.lockedUntil && row.lockedUntil > now)
    return { kind: "locked" as const, row };
  return null;
}

export async function recordAdminIpFailure(
  ipAddress: string,
  attemptedEmail: string | null,
  userAgent: string | null,
) {
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${ipAddress}))`,
    );
    const [existing] = await tx
      .select()
      .from(adminLoginIpControls)
      .where(eq(adminLoginIpControls.ipAddress, ipAddress))
      .for("update")
      .limit(1);

    const now = new Date();
    const failedAttempts = (existing?.failedAttempts ?? 0) + 1;
    let lockedUntil =
      existing?.lockedUntil && existing.lockedUntil > now
        ? existing.lockedUntil
        : null;
    let bannedAt = existing?.bannedAt ?? null;

    if (failedAttempts >= 9) {
      bannedAt = now;
      lockedUntil = null;
    } else if (failedAttempts === 6) {
      lockedUntil = new Date(now.getTime() + 30 * 60_000);
    } else if (failedAttempts === 3) {
      lockedUntil = new Date(now.getTime() + 15 * 60_000);
    }

    const values = {
      failedAttempts,
      lockedUntil,
      bannedAt,
      lastFailedAt: now,
      lastAttemptedEmail: attemptedEmail,
      lastUserAgent: userAgent,
      updatedAt: now,
    };

    if (existing) {
      const [updated] = await tx
        .update(adminLoginIpControls)
        .set(values)
        .where(eq(adminLoginIpControls.ipAddress, ipAddress))
        .returning();
      return updated;
    }

    const [created] = await tx
      .insert(adminLoginIpControls)
      .values({ ipAddress, ...values })
      .returning();
    return created;
  });
}

export async function clearAdminIpFailures(ipAddress: string) {
  await db
    .update(adminLoginIpControls)
    .set({
      failedAttempts: 0,
      lockedUntil: null,
      bannedAt: null,
      updatedAt: new Date(),
    })
    .where(eq(adminLoginIpControls.ipAddress, ipAddress));
}
