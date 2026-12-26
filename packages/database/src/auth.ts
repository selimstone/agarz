import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNull, lt, notExists, or, sql } from "drizzle-orm";
import { db } from "./connection.js";
import {
  accountActivityLogs,
  authTokens,
  adminAuditLog,
  bans,
  playerProfiles,
  nameOwnerships,
  userSessions,
  users,
  walletBalances,
} from "./schema.js";
import { hashPassword, verifyPassword } from "./password.js";

export type PublicAccount = {
  id: string;
  email: string;
  publicName: string;
};

export async function createAccount(input: {
  email: string;
  password: string;
  publicName: string;
  /** Admin-only account creation may mark the account verified and temporary. */
  temporaryExpiresAt?: Date;
  markEmailVerified?: boolean;
  /** Admin actor for atomic audit logging of temporary account creation. */
  createdByUserId?: string;
}): Promise<PublicAccount> {
  const email = input.email.trim().toLowerCase();
  const publicName = input.publicName.trim().normalize("NFKC");
  const nameKey = publicName.toLowerCase();
  if (nameKey === "guest") throw new Error("Guest is a reserved system name");
  const passwordHash = await hashPassword(input.password);

  return db.transaction(async (tx) => {
    if (
      input.temporaryExpiresAt &&
      input.temporaryExpiresAt.getTime() <= Date.now()
    ) {
      throw new Error("Temporary account expiry must be in the future");
    }

    // Serialize account creation by normalized email/name before inserting
    // any account rows. The unique index remains the final integrity guard.
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${email}, 0))`,
    );
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${nameKey}, 0))`,
    );

    const [existingEmail] = await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);
    if (existingEmail) {
      throw Object.assign(new Error("Bu e-posta adresi zaten kullanılıyor."), {
        code: "EMAIL_TAKEN",
      });
    }

    const [existingName] = await tx
      .select({
        ownerUserId: nameOwnerships.ownerUserId,
        reserved: nameOwnerships.reserved,
      })
      .from(nameOwnerships)
      .where(eq(nameOwnerships.nameKey, nameKey))
      .limit(1);
    const [existingProfile] = await tx
      .select({ userId: playerProfiles.userId })
      .from(playerProfiles)
      .where(eq(playerProfiles.publicName, publicName))
      .limit(1);
    if (existingName || existingProfile) {
      throw Object.assign(
        new Error(
          existingName?.reserved
            ? "Bu oyuncu adı sistem tarafından rezerve edilmiş."
            : "Bu oyuncu adı başka bir hesaba ait. Lütfen farklı bir isim seç.",
        ),
        { code: "NAME_TAKEN" },
      );
    }

    const [user] = await tx
      .insert(users)
      .values({
        email,
        passwordHash,
        emailVerifiedAt: input.markEmailVerified ? new Date() : null,
        isTemporary: Boolean(input.temporaryExpiresAt),
        temporaryExpiresAt: input.temporaryExpiresAt ?? null,
      })
      .returning({ id: users.id });
    if (!user) throw new Error("Account could not be created");

    await tx.insert(playerProfiles).values({
      userId: user.id,
      publicName,
    });
    await tx.insert(nameOwnerships).values({
      name: publicName,
      nameKey,
      ownerUserId: user.id,
      reserved: false,
    });
    await tx.insert(walletBalances).values({ userId: user.id });

    if (input.temporaryExpiresAt && input.createdByUserId) {
      await tx.insert(adminAuditLog).values({
        actorUserId: input.createdByUserId,
        action: "temporary_account.create",
        targetType: "user",
        targetId: user.id,
        reason: "Admin panel temporary account creation",
        afterState: {
          email,
          publicName,
          temporaryExpiresAt: input.temporaryExpiresAt.toISOString(),
        },
      });
    }

    return { id: user.id, email, publicName };
  });
}

export async function authenticateAccount(
  emailInput: string,
  password: string,
): Promise<PublicAccount | null> {
  const email = emailInput.trim().toLowerCase();
  const [record] = await db
    .select({
      id: users.id,
      email: users.email,
      passwordHash: users.passwordHash,
      status: users.status,
      emailVerifiedAt: users.emailVerifiedAt,
      isTemporary: users.isTemporary,
      temporaryExpiresAt: users.temporaryExpiresAt,
      publicName: playerProfiles.publicName,
    })
    .from(users)
    .innerJoin(playerProfiles, eq(playerProfiles.userId, users.id))
    .where(eq(users.email, email))
    .limit(1);

  if (
    !record ||
    record.status !== "active" ||
    !record.email ||
    !record.passwordHash ||
    !record.emailVerifiedAt ||
    (record.isTemporary &&
      (!record.temporaryExpiresAt ||
        record.temporaryExpiresAt.getTime() <= Date.now()))
  )
    return null;
  if (!(await verifyPassword(password, record.passwordHash))) return null;
  const [activeBan] = await db
    .select({ id: bans.id })
    .from(bans)
    .where(
      and(
        eq(bans.userId, record.id),
        isNull(bans.revokedAt),
        or(isNull(bans.expiresAt), gt(bans.expiresAt, new Date())),
      ),
    )
    .limit(1);
  if (activeBan) return null;
  return { id: record.id, email: record.email, publicName: record.publicName };
}

export async function createSession(
  userId: string,
  userAgent?: string | null,
): Promise<{ token: string; expiresAt: Date }> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1_000);
  const tokenHash = createHash("sha256").update(token).digest("hex");

  await db.insert(userSessions).values({
    userId,
    tokenHash,
    expiresAt,
    userAgent: userAgent?.slice(0, 512) ?? null,
  });

  return { token, expiresAt };
}

export async function getSession(token: string): Promise<PublicAccount | null> {
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const [record] = await db
    .select({
      id: users.id,
      email: users.email,
      publicName: playerProfiles.publicName,
      expiresAt: userSessions.expiresAt,
      status: users.status,
      emailVerifiedAt: users.emailVerifiedAt,
      isTemporary: users.isTemporary,
      temporaryExpiresAt: users.temporaryExpiresAt,
      lastSeenAt: userSessions.lastSeenAt,
    })
    .from(userSessions)
    .innerJoin(users, eq(users.id, userSessions.userId))
    .innerJoin(playerProfiles, eq(playerProfiles.userId, users.id))
    .where(
      and(
        eq(userSessions.tokenHash, tokenHash),
        gt(userSessions.expiresAt, new Date()),
        eq(users.status, "active"),
        or(
          eq(users.isTemporary, false),
          gt(users.temporaryExpiresAt, new Date()),
        ),
        notExists(
          db
            .select({ id: bans.id })
            .from(bans)
            .where(
              and(
                eq(bans.userId, userSessions.userId),
                isNull(bans.revokedAt),
                or(isNull(bans.expiresAt), gt(bans.expiresAt, new Date())),
              ),
            ),
        ),
      ),
    )
    .limit(1);

  if (!record || !record.email || !record.emailVerifiedAt) return null;

  // Update session activity at most once per five minutes.
  const lastSeenCutoff = new Date(Date.now() - 5 * 60 * 1_000);
  if (record.lastSeenAt < lastSeenCutoff) {
    await db
      .update(userSessions)
      .set({ lastSeenAt: new Date() })
      .where(
        and(
          eq(userSessions.tokenHash, tokenHash),
          lt(userSessions.lastSeenAt, lastSeenCutoff),
        ),
      );
  }

  return { id: record.id, email: record.email, publicName: record.publicName };
}

export type AuthTokenType = "email_verification" | "password_reset";

export async function createAuthToken(
  userId: string,
  tokenType: AuthTokenType,
  lifetimeMs: number,
): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const now = new Date();
  await db.transaction(async (tx) => {
    await tx
      .delete(authTokens)
      .where(
        and(
          eq(authTokens.userId, userId),
          eq(authTokens.tokenType, tokenType),
          isNull(authTokens.consumedAt),
        ),
      );
    await tx.insert(authTokens).values({
      userId,
      tokenHash,
      tokenType,
      expiresAt: new Date(now.getTime() + lifetimeMs),
    });
  });
  return token;
}

export async function verifyEmailWithToken(token: string): Promise<boolean> {
  const tokenHash = createHash("sha256").update(token).digest("hex");
  return db.transaction(async (tx) => {
    const [record] = await tx
      .select({
        id: authTokens.id,
        userId: authTokens.userId,
        expiresAt: authTokens.expiresAt,
        consumedAt: authTokens.consumedAt,
      })
      .from(authTokens)
      .where(
        and(
          eq(authTokens.tokenHash, tokenHash),
          eq(authTokens.tokenType, "email_verification"),
        ),
      )
      .for("update")
      .limit(1);
    if (!record || record.consumedAt || record.expiresAt <= new Date())
      return false;
    await tx
      .update(authTokens)
      .set({ consumedAt: new Date() })
      .where(eq(authTokens.id, record.id));
    const verifiedAt = new Date();
    await tx
      .update(users)
      .set({ emailVerifiedAt: verifiedAt })
      .where(eq(users.id, record.userId));
    await tx.insert(accountActivityLogs).values({
      actorUserId: record.userId,
      subjectUserId: record.userId,
      action: "auth.email.verify",
      targetType: "user",
      targetId: record.userId,
      source: "email_verification",
      afterState: { emailVerifiedAt: verifiedAt.toISOString() },
    });
    return true;
  });
}

export async function resetPasswordWithToken(
  token: string,
  password: string,
): Promise<boolean> {
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const passwordHash = await hashPassword(password);
  return db.transaction(async (tx) => {
    const [record] = await tx
      .select({
        id: authTokens.id,
        userId: authTokens.userId,
        expiresAt: authTokens.expiresAt,
        consumedAt: authTokens.consumedAt,
      })
      .from(authTokens)
      .where(
        and(
          eq(authTokens.tokenHash, tokenHash),
          eq(authTokens.tokenType, "password_reset"),
        ),
      )
      .for("update")
      .limit(1);
    if (!record || record.consumedAt || record.expiresAt <= new Date())
      return false;
    await tx
      .update(authTokens)
      .set({ consumedAt: new Date() })
      .where(eq(authTokens.id, record.id));
    await tx
      .update(users)
      .set({ passwordHash, updatedAt: new Date() })
      .where(eq(users.id, record.userId));
    await tx.delete(userSessions).where(eq(userSessions.userId, record.userId));
    await tx.insert(accountActivityLogs).values({
      actorUserId: record.userId,
      subjectUserId: record.userId,
      action: "auth.password.reset",
      targetType: "user",
      targetId: record.userId,
      source: "password_reset",
      metadata: { allSessionsRevoked: true },
    });
    return true;
  });
}

export async function changeAccountPassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
): Promise<boolean> {
  if (!newPassword || newPassword.length < 10 || newPassword.length > 128) {
    throw new Error("New password must contain between 10 and 128 characters.");
  }

  return db.transaction(async (tx) => {
    const [account] = await tx
      .select({ passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.id, userId))
      .for("update")
      .limit(1);

    if (
      !account?.passwordHash ||
      !(await verifyPassword(currentPassword, account.passwordHash))
    ) {
      return false;
    }

    const passwordHash = await hashPassword(newPassword);
    await tx
      .update(users)
      .set({ passwordHash, updatedAt: new Date() })
      .where(eq(users.id, userId));

    await tx.delete(userSessions).where(eq(userSessions.userId, userId));
    await tx.delete(authTokens).where(eq(authTokens.userId, userId));

    await tx.insert(accountActivityLogs).values({
      actorUserId: userId,
      subjectUserId: userId,
      action: "auth.password.change",
      targetType: "user",
      targetId: userId,
      source: "account_security",
      metadata: { allSessionsRevoked: true, authTokensRevoked: true },
    });

    return true;
  });
}

export async function revokeSession(token: string): Promise<void> {
  const tokenHash = createHash("sha256").update(token).digest("hex");
  await db.delete(userSessions).where(eq(userSessions.tokenHash, tokenHash));
}

export async function isAccountAllowedToPlay(userId: string): Promise<boolean> {
  const [account] = await db
    .select({
      status: users.status,
      isTemporary: users.isTemporary,
      temporaryExpiresAt: users.temporaryExpiresAt,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (
    !account ||
    account.status !== "active" ||
    (account.isTemporary &&
      (!account.temporaryExpiresAt ||
        account.temporaryExpiresAt.getTime() <= Date.now()))
  )
    return false;

  const [activeBan] = await db
    .select({ id: bans.id })
    .from(bans)
    .where(
      and(
        eq(bans.userId, userId),
        isNull(bans.revokedAt),
        or(isNull(bans.expiresAt), gt(bans.expiresAt, new Date())),
      ),
    )
    .limit(1);
  return !activeBan;
}
