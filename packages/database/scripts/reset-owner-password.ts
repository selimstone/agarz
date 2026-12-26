import { and, eq } from "drizzle-orm";
import { db, sql } from "../src/connection.js";
import { hashPassword } from "../src/password.js";
import { adminRoles, userSessions, users } from "../src/schema.js";

function promptHidden(label: string): Promise<string> {
  const input = process.stdin;
  if (!input.isTTY || typeof input.setRawMode !== "function") {
    return Promise.reject(
      new Error(
        "Run this command in an interactive PowerShell or terminal window.",
      ),
    );
  }

  return new Promise((resolve, reject) => {
    let value = "";
    const finish = (error?: Error) => {
      input.off("data", onData);
      input.setRawMode(false);
      input.pause();
      process.stdout.write("\n");
      if (error) reject(error);
      else resolve(value);
    };

    const onData = (chunk: Buffer | string) => {
      for (const character of String(chunk)) {
        if (character === "\u0003") {
          finish(new Error("Password reset cancelled."));
          return;
        }
        if (character === "\r" || character === "\n") {
          finish();
          return;
        }
        if (character === "\u007f" || character === "\b") {
          const characters = Array.from(value);
          if (characters.length > 0) {
            characters.pop();
            value = characters.join("");
            process.stdout.write("\b \b");
          }
          continue;
        }
        if (character >= " " && character !== "\u007f") {
          value += character;
          process.stdout.write("*");
        }
      }
    };

    process.stdout.write(label);
    input.setEncoding("utf8");
    input.setRawMode(true);
    input.resume();
    input.on("data", onData);
  });
}

async function main() {
  const ownerEmail = process.env.ADMIN_OWNER_EMAIL?.trim().toLowerCase();
  if (!ownerEmail) {
    throw new Error(
      "Set ADMIN_OWNER_EMAIL in .env to the email address of the existing owner account.",
    );
  }

  const [owner] = await db
    .select({ id: users.id })
    .from(users)
    .innerJoin(adminRoles, eq(adminRoles.userId, users.id))
    .where(and(eq(users.email, ownerEmail), eq(adminRoles.role, "owner")))
    .limit(1);

  if (!owner) {
    throw new Error(
      "No owner account matches ADMIN_OWNER_EMAIL. No password was changed.",
    );
  }

  process.stdout.write(
    `Reset password for the existing owner account: ${ownerEmail}\n`,
  );
  const password = await promptHidden("New password (10-128 characters): ");
  if (password.length < 10 || password.length > 128) {
    throw new Error(
      "Password must contain between 10 and 128 characters. No password was changed.",
    );
  }

  const confirmation = await promptHidden("Repeat new password: ");
  if (password !== confirmation) {
    throw new Error("Passwords do not match. No password was changed.");
  }

  const passwordHash = await hashPassword(password);
  await db.transaction(async (tx) => {
    await tx
      .update(users)
      .set({ passwordHash, updatedAt: new Date() })
      .where(eq(users.id, owner.id));
    // Revoke existing sessions so the new credential is required everywhere.
    await tx.delete(userSessions).where(eq(userSessions.userId, owner.id));
  });

  process.stdout.write(
    "Owner password updated successfully. Existing owner sessions were revoked.\n",
  );
}

main()
  .catch((error: unknown) => {
    process.stderr.write(
      `${error instanceof Error ? error.message : "Unknown error"}\n`,
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await sql.end({ timeout: 5 });
  });
