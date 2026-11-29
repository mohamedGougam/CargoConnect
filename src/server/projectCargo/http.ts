import { NextResponse } from "next/server";
import { ProjectCargoError } from "@/domain/projectCargo/policy";
import { readSessionUser } from "@/server/commercial/auth";
import type { Actor } from "./service";
import { roleForUser } from "./service";

export async function actorFromSession(): Promise<Actor> {
  const user = await readSessionUser();
  if (!user) {
    throw new ProjectCargoError("UNAUTHENTICATED", "Sign in required.", 401);
  }
  const role = roleForUser(user.id);
  if (!role) {
    throw new ProjectCargoError(
      "NO_ROLE",
      "This account has no project-cargo role. Commercial and operations access are assigned separately.",
      403,
    );
  }
  return {
    userId: user.id,
    email: user.email,
    fullName: user.fullName,
    role,
  };
}

export function projectCargoJson(data: unknown, status = 200): NextResponse {
  return NextResponse.json(data, { status });
}

export function projectCargoError(error: unknown): NextResponse {
  if (error instanceof ProjectCargoError) {
    return NextResponse.json(
      { error: { code: error.code, message: error.message } },
      { status: error.status },
    );
  }
  const message = error instanceof Error ? error.message : "Something went wrong";
  return NextResponse.json(
    { error: { code: "INTERNAL_ERROR", message } },
    { status: 500 },
  );
}
