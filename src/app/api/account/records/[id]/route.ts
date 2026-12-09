import { NextResponse } from "next/server";
import { fail, isUser, originGuard, readJson, requireUser } from "@/server/account/http";
import {
  deleteRecord,
  getOwnRecord,
  listOwnEnquiries,
  updateRecord,
} from "@/server/account/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function idFrom(context: { params: Promise<{ id: string }> }): Promise<string> {
  const { id } = await context.params;
  return id;
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  if (!isUser(user)) return user;
  const id = await idFrom(context);
  const record = await getOwnRecord(user.id, id);
  if (!record) return fail("Record not found.", 404);
  const enquiries = await listOwnEnquiries(user.id, id);
  return NextResponse.json({ record, enquiries });
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const blocked = originGuard(request);
  if (blocked) return blocked;
  const user = await requireUser();
  if (!isUser(user)) return user;
  const body = await readJson(request);
  if (body instanceof NextResponse) return body;
  const result = await updateRecord({
    userId: user.id,
    id: await idFrom(context),
    title: body.title,
    fields: body.fields,
    internalNotes: body.internalNotes,
  });
  if ("error" in result) return fail(result.error, result.error === "Record not found." ? 404 : 400);
  return NextResponse.json(result);
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const blocked = originGuard(request);
  if (blocked) return blocked;
  const user = await requireUser();
  if (!isUser(user)) return user;
  const result = await deleteRecord(user.id, await idFrom(context));
  if ("error" in result) return fail(result.error, 404);
  return NextResponse.json(result);
}
