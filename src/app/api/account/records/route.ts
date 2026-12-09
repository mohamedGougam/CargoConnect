import { NextResponse } from "next/server";
import { isRecordKind } from "@/domain/account/types";
import { fail, isUser, originGuard, readJson, requireUser } from "@/server/account/http";
import { createRecord, listOwnRecords } from "@/server/account/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const user = await requireUser();
  if (!isUser(user)) return user;
  const records = await listOwnRecords(user.id);
  return NextResponse.json({ records });
}

export async function POST(request: Request) {
  const blocked = originGuard(request);
  if (blocked) return blocked;
  const user = await requireUser();
  if (!isUser(user)) return user;
  const body = await readJson(request);
  if (body instanceof NextResponse) return body;
  if (!isRecordKind(body.kind)) return fail("Choose a record type.");
  const result = await createRecord({
    user,
    kind: body.kind,
    title: body.title,
    fields: body.fields,
    internalNotes: body.internalNotes,
  });
  if ("error" in result) return fail(result.error);
  return NextResponse.json(result, { status: 201 });
}
