import { isIP } from "node:net";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@agarz/database";
import { adminLoginIpControls } from "@agarz/database/schema";
import type { NextRequest } from "next/server";

export function resolveAdminClientIp(request: NextRequest): string | null {
  const candidates = [
    request.headers.get("x-real-ip"),
    request.headers.get("cf-connecting-ip"),
    request.headers.get("x-forwarded-for")?.split(",")[0] ?? null,
  ];

  for (const candidate of candidates) {
    if (!candidate) continue;
    const trimmed = candidate.trim();
    const normalized = trimmed.toLowerCase().startsWith("::ffff:")
      ? trimmed.slice(7)
      : trimmed;
    if (isIP(normalized)) return normalized;
  }

  return process.env.NODE_ENV === "production" ? null : "127.0.0.1";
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
    .where(and(eq(adminLoginIpControls.ipAddress, ipAddress)));
}
