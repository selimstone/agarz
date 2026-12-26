import { eq } from "drizzle-orm";
import { db, sql } from "../src/connection.js";
import { adminRoles, users } from "../src/schema.js";

async function main() {
  const ownerEmail = process.env.ADMIN_OWNER_EMAIL?.trim().toLowerCase();
  if (!ownerEmail)
    throw new Error(
      "Set ADMIN_OWNER_EMAIL to the email address of the account that should become the initial owner.",
    );

  const [account] = await db
    .select({ id: users.id, email: users.email })
    .from(users)
    .where(eq(users.email, ownerEmail))
    .limit(1);
  if (!account)
    throw new Error(
      "No account with ADMIN_OWNER_EMAIL exists. Register that account first.",
    );

  const [existingOwner] = await db
    .select({ userId: adminRoles.userId })
    .from(adminRoles)
    .where(eq(adminRoles.role, "owner"))
    .limit(1);

  if (existingOwner) {
    if (existingOwner.userId === account.id) {
      process.stdout.write(
        "Initial owner is already configured for this account.\n",
      );
      return;
    }
    throw new Error(
      "An owner already exists. Use the existing owner account to manage admin roles.",
    );
  }

  await db.insert(adminRoles).values({
    userId: account.id,
    role: "owner",
    grantedByUserId: null,
  });

  process.stdout.write(`Initial owner role granted to ${ownerEmail}.\n`);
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
