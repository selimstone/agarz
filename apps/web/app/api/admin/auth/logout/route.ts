import { NextRequest, NextResponse } from "next/server";
import { getAdminRequestUser, isSameOriginRequest, clearAdminSessionCookie } from "@/lib/auth-session";
import { recordAccountActivity } from "@/lib/activity-log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  }

  const user = await getAdminRequestUser(request).catch(() => null);
  if (user) {
    await recordAccountActivity({
      actorUserId: user.id,
      subjectUserId: user.id,
      action: "auth.logout",
      targetType: "admin_session",
      source: "admin_logout",
    });
  }

  const response = NextResponse.json(
    { success: true },
    { headers: { "Cache-Control": "no-store" } },
  );
  return clearAdminSessionCookie(request, response);
}
