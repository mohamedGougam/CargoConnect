import { NextResponse } from "next/server";
import { changePassword } from "@/server/account/service";
import { fail, isUser, originGuard, readJson, requireUser } from "@/server/account/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = originGuard(request);
  if (blocked) return blocked;
  const user = await requireUser();
  if (!isUser(user)) return user;
  const body = await readJson(request);
  if (body instanceof NextResponse) return body;
  const result = await changePassword({
    userId: user.id,
    currentPassword: typeof body.currentPassword === "string" ? body.currentPassword : "",
    newPassword: typeof body.newPassword === "string" ? body.newPassword : "",
  });
  if ("error" in result) return fail(result.error);
  return NextResponse.json({ ok: true });
}
