import { createHash } from "node:crypto";
import { lt, sql } from "drizzle-orm";
import { db } from "./connection.js";
import { apiRateLimits } from "./schema.js";

let callsSinceCleanup = 0;

export async function consumeApiRateLimit(
  scopeAndAddress: string,
  limit: number,
  windowMs: number,
): Promise<boolean> {
  if (
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    !Number.isSafeInteger(windowMs) ||
    windowMs < 1_000
  ) {
    throw new Error("Invalid rate limit configuration");
  }

  const now = Date.now();
  const windowStart = new Date(Math.floor(now / windowMs) * windowMs);
  const expiresAt = new Date(windowStart.getTime() + windowMs);
  const keyHash = createHash("sha256").update(scopeAndAddress).digest("hex");

  const [bucket] = await db
    .insert(apiRateLimits)
    .values({
      keyHash,
      requestCount: 1,
      windowStartedAt: windowStart,
      expiresAt,
    })
    .onConflictDoUpdate({
      target: apiRateLimits.keyHash,
      set: {
        // Raw SQL template interpolations do not automatically apply the column's
        // timestamp encoder. Use sql.param so postgres-js receives an ISO string
        // instead of a JavaScript Date object for these CASE expressions.
        requestCount: sql`CASE WHEN ${apiRateLimits.windowStartedAt} < ${sql.param(windowStart, apiRateLimits.windowStartedAt)} THEN 1 ELSE ${apiRateLimits.requestCount} + 1 END`,
        windowStartedAt: sql`CASE WHEN ${apiRateLimits.windowStartedAt} < ${sql.param(windowStart, apiRateLimits.windowStartedAt)} THEN ${sql.param(windowStart, apiRateLimits.windowStartedAt)} ELSE ${apiRateLimits.windowStartedAt} END`,
        expiresAt,
      },
    })
    .returning({ requestCount: apiRateLimits.requestCount });

  callsSinceCleanup += 1;
  if (callsSinceCleanup >= 128) {
    callsSinceCleanup = 0;
    void db
      .delete(apiRateLimits)
      .where(lt(apiRateLimits.expiresAt, new Date()))
      .catch(() => undefined);
  }

  return Boolean(bucket && bucket.requestCount <= limit);
}
