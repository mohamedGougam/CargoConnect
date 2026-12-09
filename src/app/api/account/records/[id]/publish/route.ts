import { NextResponse } from "next/server";
import { fail, isUser, originGuard, readJson, requireUser } from "@/server/account/http";
import { publishRecord } from "@/server/account/service";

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
  const result = await publishRecord({
    user,
    id,
    keys: body.keys,
    title: body.title,
    fields: body.fields,
    internalNotes: body.internalNotes,
  });
  if ("error" in result) return fail(result.error, result.error === "Record not found." ? 404 : 400);
  return NextResponse.json({ record: result.record, listing: result.listing });
}
