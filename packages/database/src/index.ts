import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "./schema.js";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL must be configured before importing @agarz/database");
}

export const sql = postgres(databaseUrl, { max: 10, prepare: false });
export const db = drizzle(sql, { schema });
export type Database = typeof db;
export * from "./schema.js";

export { creditGold, debitGold } from "./wallet.js";
