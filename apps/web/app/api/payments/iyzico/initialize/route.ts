import { NextResponse } from "next/server";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST() {
  return NextResponse.json(
    {
      error:
        "Gerçek para ile Gold satın alma bu projede devre dışı bırakıldı. Gold yalnızca yönetici tarafından eklenebilir.",
    },
    { status: 410 },
  );
}
