import { NextResponse } from "next/server";
import { readSessionUser } from "@/server/commercial/auth";
import { observeOwnedShipment } from "@/server/execution/observationWatcher";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Owner-triggered position check. Replaces the removed paid cron. */
export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const user = await readSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const { id } = await context.params;
  const result = await observeOwnedShipment({ bookingId: id, userId: user.id });
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  return NextResponse.json(result);
}
