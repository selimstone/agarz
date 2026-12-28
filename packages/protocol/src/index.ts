import { z } from "zod";

export const ClientMessageSchema = z.discriminatedUnion("type", [
  z
    .object({ type: z.literal("auth"), ticket: z.string().min(20).max(4_096) })
    .strict(),
  z
    .object({
      type: z.literal("input"),
      sequence: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
      x: z.number().finite().min(0).max(10_000),
      y: z.number().finite().min(0).max(10_000),
    })
    .strict(),
  z.object({ type: z.literal("split") }).strict(),
  z.object({ type: z.literal("eject") }).strict(),
  z
    .object({ type: z.literal("goldBoost"), tier: z.enum(["small", "large"]) })
    .strict(),
  z
    .object({
      type: z.literal("chat"),
      channel: z.enum(["everyone", "team", "clan"]),
      message: z.string().trim().min(1).max(200),
    })
    .strict(),
  z
    .object({
      type: z.literal("rename"),
      name: z
        .string()
        .trim()
        .min(1)
        .max(24)
        .regex(/^[\p{L}\p{N}_ .-]+$/u),
    })
    .strict(),
  z
    .object({
      type: z.literal("skin"),
      skinId: z.string().uuid().nullable(),
    })
    .strict(),
  z.object({ type: z.literal("ping"), sentAt: z.number().finite() }).strict(),
]);

export type ClientMessage = z.infer<typeof ClientMessageSchema>;

export const PROTOCOL_VERSION = 1;
