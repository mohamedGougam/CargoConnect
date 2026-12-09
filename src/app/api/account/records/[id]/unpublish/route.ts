import { NextResponse } from "next/server";
import { fail, isUser, originGuard, requireUser } from "@/server/account/http";
import { unpublishRecord } from "@/server/account/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const blocked = originGuard(request);
  if (blocked) return blocked;
  const user = await requireUser();
  if (!isUser(user)) return user;
  const { id } = await context.params;
  const result = await unpublishRecord(user.id, id);
  if ("error" in result) return fail(result.error, 404);
  return NextResponse.json(result);
}
