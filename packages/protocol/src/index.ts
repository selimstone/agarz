import { z } from "zod";

export const ClientMessageSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("input"),
    sequence: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
    x: z.number().finite().min(0).max(6_000),
    y: z.number().finite().min(0).max(6_000),
  }).strict(),
  z.object({ type: z.literal("join"), name: z.string().trim().min(1).max(24) }).strict(),
  z.object({ type: z.literal("split") }).strict(),
  z.object({ type: z.literal("eject") }).strict(),
  z.object({ type: z.literal("ping"), sentAt: z.number().finite() }).strict(),
]);

export type ClientMessage = z.infer<typeof ClientMessageSchema>;

export const PROTOCOL_VERSION = 1;
