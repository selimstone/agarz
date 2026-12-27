import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin-access";
import { isSameOriginRequest, readJsonBody } from "@/lib/auth-session";
import {
  callGameServerAdmin,
  getGameServerAdminUrls,
} from "@/lib/game-server-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const commandSchema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.enum(["start-match", "end-match"]),
      roomId: z.enum([
        "ffa-1",
        "ffa-2",
        "ffa-3",
        "ffa-4",
        "ffa-5",
        "ffa-6",
        "safe-zone-1",
        "safe-zone-2",
      ]),
      reason: z.string().trim().min(5).max(240).optional(),
    })
    .strict(),
  z
    .object({
      action: z.enum(["score-add", "gold-add"]),
      roomId: z.enum(["ffa-1", "ffa-2", "ffa-3", "ffa-4", "ffa-5", "ffa-6"]),
      accountId: z.string().uuid(),
      amount: z.number().int().min(1).max(1_000_000),
      reason: z.string().trim().min(5).max(240),
    })
    .strict(),
]);

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const access = await requireAdmin(request, ["owner"]);
  if (!access.ok) return access.response;

  const parsed = commandSchema.safeParse(await readJsonBody(request, 8_192));
  if (!parsed.success)
    return NextResponse.json(
      { error: "Geçersiz FFA yönetim komutu." },
      { status: 400 },
    );

  const urls = getGameServerAdminUrls();
  if (!urls.length)
    return NextResponse.json(
      {
        error:
          "GAME_SERVER_ADMIN_URLS veya GAME_SERVER_PUBLIC_URL ayarlanmamış.",
      },
      { status: 503 },
    );

  const command = parsed.data;
  const isPlayerAdjustment = "accountId" in command;
  const pathname = isPlayerAdjustment
    ? "/admin/player-adjust"
    : "/admin/room-action";
  const body = isPlayerAdjustment
    ? {
        roomId: command.roomId,
        accountId: command.accountId,
        actorUserId: access.user.id,
        reason: command.reason,
        scoreDelta: command.action === "score-add" ? command.amount : 0,
        goldDelta: command.action === "gold-add" ? command.amount : 0,
      }
    : {
        roomId: command.roomId,
        action: command.action === "start-match" ? "start" : "end",
        actorUserId: access.user.id,
        reason:
          command.reason ??
          (command.action === "start-match"
            ? "Admin FFA maç süresini başlattı."
            : "Admin tarafından maç sonlandırıldı."),
      };

  const results = await Promise.all(
    urls.map((url) =>
      callGameServerAdmin<Record<string, unknown>>(url, pathname, {
        method: "POST",
        body,
      }),
    ),
  );
  const success = results.find((result) => result.ok);
  if (!success) {
    return NextResponse.json(
      {
        error:
          results.find((result) => result.status === 401)?.error ??
          results.find((result) => result.status === 0)?.error ??
          "İstenen FFA odasının sahibi olan çalışan oyun sunucusu bulunamadı.",
        servers: results.map((result) => ({
          url: result.url,
          status: result.status,
          error: result.error ?? null,
        })),
      },
      { status: 503 },
    );
  }

  return NextResponse.json(
    {
      success: true,
      action: command.action,
      result: success.data,
      server: success.url,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
