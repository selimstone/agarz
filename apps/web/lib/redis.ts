import { createClient } from "redis";

type AgarzRedisClient = ReturnType<typeof createClient>;
const globalRedis = globalThis as typeof globalThis & {
  __agarzWebRedis?: AgarzRedisClient;
  __agarzWebRedisPromise?: Promise<AgarzRedisClient>;
};

export async function getWebRedisClient(): Promise<AgarzRedisClient> {
  const url = process.env.REDIS_URL;
  if (!url) throw new Error("REDIS_URL is not configured.");
  if (globalRedis.__agarzWebRedis?.isOpen) return globalRedis.__agarzWebRedis;
  if (globalRedis.__agarzWebRedisPromise)
    return globalRedis.__agarzWebRedisPromise;

  const client = createClient({ url });
  client.on("error", (error) => console.error("Web Redis client error", error));
  globalRedis.__agarzWebRedisPromise = client
    .connect()
    .then(() => {
      globalRedis.__agarzWebRedis = client;
      return client;
    })
    .catch((error: unknown) => {
      globalRedis.__agarzWebRedisPromise = undefined;
      throw error;
    });
  return globalRedis.__agarzWebRedisPromise;
}
