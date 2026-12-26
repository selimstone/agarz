import { NextRequest, NextResponse } from "next/server";
import {
  clearSessionCookie,
  getRequestUser,
  isSameOriginRequest,
} from "@/lib/auth-session";
import { recordAccountActivity } from "@/lib/activity-log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  }
  const user = await getRequestUser(request).catch(() => null);
  if (user) {
    await recordAccountActivity({
      actorUserId: user.id,
      subjectUserId: user.id,
      action: "auth.logout",
      targetType: "session",
      source: "web_logout",
    });
  }
  const response = NextResponse.json(
    { success: true },
    { headers: { "Cache-Control": "no-store" } },
  );
  return clearSessionCookie(request, response);
}
