import { NextResponse } from "next/server";
import { readSessionUser, type SessionUser } from "@/server/commercial/auth";
import { assertTrustedOrigin } from "@/server/ops/csrf";

export async function requireUser(): Promise<SessionUser | NextResponse> {
  const user = await readSessionUser();
  if (!user) {
    return NextResponse.json(
      { error: { code: "UNAUTHENTICATED", message: "Sign in to continue." } },
      { status: 401 },
    );
  }
  return user;
}

export function isUser(value: SessionUser | NextResponse): value is SessionUser {
  return !(value instanceof NextResponse);
}

export function originGuard(request: Request): NextResponse | null {
  const origin = assertTrustedOrigin(request);
  if (origin.ok) return null;
  return NextResponse.json(
    { error: { code: origin.code, message: origin.error } },
    { status: 403 },
  );
}

export function fail(message: string, status = 400): NextResponse {
  return NextResponse.json(
    { error: { code: "REQUEST_FAILED", message } },
    { status },
  );
}

export async function readJson(request: Request): Promise<Record<string, unknown> | NextResponse> {
  try {
    const body = (await request.json()) as unknown;
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return fail("Invalid JSON");
    }
    return body as Record<string, unknown>;
  } catch {
    return fail("Invalid JSON");
  }
}
