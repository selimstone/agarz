import { readFile } from "node:fs/promises";
import postgres from "postgres";

const databaseUrl = process.env.DATABASE_URL ?? process.env.DIRECT_URL;
if (!databaseUrl) throw new Error("DIRECT_URL veya DATABASE_URL tanımlanmalı.");
const hostname = new URL(databaseUrl).hostname;
if (
  !["localhost", "127.0.0.1", "::1"].includes(hostname) &&
  process.env.ALLOW_REMOTE_DB_MIGRATIONS !== "true"
) {
  throw new Error(
    `Uzak DB hedefi (${hostname}) algılandı. Hedefin geliştirme veritabanı olduğunu doğrulamadan migration durduruldu; açık onay için ALLOW_REMOTE_DB_MIGRATIONS=true kullan.`,
  );
}
const isLocalDatabase = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(
  hostname,
);
const client = postgres(databaseUrl, {
  max: 1,
  ssl: isLocalDatabase ? false : "require",
});
try {
  const migration = await readFile(
    new URL("../migrations/0030_admin_ffa_schema_repair.sql", import.meta.url),
    "utf8",
  );
  await client.unsafe(migration);
  process.stdout.write("Admin/FFA şema onarımı tamamlandı.\\n");
} finally {
  await client.end();
}
