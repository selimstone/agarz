import { setDefaultResultOrder } from "node:dns";
import postgres from "postgres";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "./schema.js";

type PostgresClient = ReturnType<typeof postgres>;
type DrizzleDatabase = PostgresJsDatabase<typeof schema>;

function isPrivateIpv4Host(hostname: string): boolean {
  const parts = hostname.split(".");
  if (parts.length !== 4 || parts.some((part) => !/^\d+$/.test(part))) {
    return false;
  }
  const [a, b] = parts.map(Number);
  return (
    a === 10 ||
    (a === 192 && b === 168) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 169 && b === 254)
  );
}

let client: PostgresClient | null = null;
let database: DrizzleDatabase | null = null;

function getClient(): PostgresClient {
  if (client) return client;
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl)
    throw new Error(
      "DATABASE_URL must be configured before using @agarz/database",
    );

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(databaseUrl);
  } catch {
    throw new Error("DATABASE_URL must be a valid PostgreSQL connection URL");
  }
  if (
    parsedUrl.protocol !== "postgres:" &&
    parsedUrl.protocol !== "postgresql:"
  ) {
    throw new Error(
      "DATABASE_URL must use the postgres:// or postgresql:// protocol",
    );
  }

  if (
    isPrivateIpv4Host(parsedUrl.hostname) &&
    parsedUrl.hostname !== "127.0.0.1"
  ) {
    throw new Error(
      "DATABASE_URL points to a private LAN address. Replace the legacy 192.168.1.1:5432/local-network host with the Supabase Session Pooler connection string from Project Settings > Database.",
    );
  }

  // The Supabase shared pooler hostname is IPv4-only. Prefer IPv4 before
  // opening the PostgreSQL socket to avoid Node selecting an unusable AAAA route.
  if (parsedUrl.hostname.endsWith(".pooler.supabase.com")) {
    setDefaultResultOrder("ipv4first");
  }

  // Supabase's pooler does not support prepared statements.
  // A modest per-process pool avoids consuming the project's connection budget.
  const poolSize = Number.parseInt(process.env.DATABASE_POOL_SIZE ?? "3", 10);
  if (!Number.isInteger(poolSize) || poolSize < 1 || poolSize > 20) {
    throw new Error("DATABASE_POOL_SIZE must be an integer between 1 and 20");
  }

  const normalizedHostname = parsedUrl.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  const useTls = !["localhost", "127.0.0.1", "::1"].includes(
    normalizedHostname,
  );

  client = postgres(databaseUrl, {
    max: poolSize,
    prepare: false,
    ssl: useTls ? "require" : false,
    connect_timeout: 30,
    idle_timeout: 20,
  });
  return client;
}

function getDatabase(): DrizzleDatabase {
  if (!database) database = drizzle(getClient(), { schema });
  return database;
}

// Lazy proxies keep Next.js build-time route analysis independent from deployment secrets.
export const sql = new Proxy({} as PostgresClient, {
  get(_target, property) {
    const instance = getClient();
    const value = Reflect.get(instance, property, instance) as unknown;
    return typeof value === "function" ? value.bind(instance) : value;
  },
});

export const db = new Proxy({} as DrizzleDatabase, {
  get(_target, property) {
    const instance = getDatabase();
    const value = Reflect.get(instance, property, instance) as unknown;
    return typeof value === "function" ? value.bind(instance) : value;
  },
});

export async function closeDatabase(): Promise<void> {
  const current = client;
  client = null;
  database = null;
  if (current) await current.end({ timeout: 5 });
}

export type Database = DrizzleDatabase;
