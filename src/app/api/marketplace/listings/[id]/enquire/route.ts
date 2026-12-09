import { NextResponse } from "next/server";
import { createEnquiry } from "@/server/account/service";
import { fail, isUser, originGuard, readJson, requireUser } from "@/server/account/http";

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
  const body = await readJson(request);
  if (body instanceof NextResponse) return body;
  const { id } = await context.params;
  const result = await createEnquiry({ user, listingId: id, message: body.message });
  if ("error" in result) return fail(result.error, result.error === "That listing is not available." ? 404 : 400);
  return NextResponse.json(result, { status: 201 });
}
