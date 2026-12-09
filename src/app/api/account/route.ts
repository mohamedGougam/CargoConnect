import { NextResponse } from "next/server";
import { fail, isUser, originGuard, readJson, requireUser } from "@/server/account/http";
import { readProfile, updateProfile } from "@/server/account/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const user = await requireUser();
  if (!isUser(user)) return user;
  const profile = await readProfile(user.id);
  if (!profile) return fail("Account not found.", 404);
  return NextResponse.json(profile);
}

export async function PATCH(request: Request) {
  const blocked = originGuard(request);
  if (blocked) return blocked;
  const user = await requireUser();
  if (!isUser(user)) return user;
  const body = await readJson(request);
  if (body instanceof NextResponse) return body;
  const result = await updateProfile(user.id, body);
  if ("error" in result) return fail(result.error);
  const profile = await readProfile(user.id);
  return NextResponse.json(profile);
}
