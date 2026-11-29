import { randomBytes } from "crypto";
import { NextResponse } from "next/server";
import { hashPassword } from "@/server/commercial/auth";
import { createUser, findUserByEmail } from "@/server/commercial/store";
import { projectCargoError, projectCargoJson } from "@/server/projectCargo/http";
import {
  assignProjectCargoRole,
  updateAlertSettings,
} from "@/server/projectCargo/service";
import type { Actor } from "@/server/projectCargo/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEMO_ACCOUNTS = [
  {
    email: "commercial.demo@cargoconnect.local",
    password: "Demo-Commercial-1",
    fullName: "Commercial Demo",
    role: "commercial" as const,
  },
  {
    email: "operations.demo@cargoconnect.local",
    password: "Demo-Operations-1",
    fullName: "Operations Demo",
    role: "operations" as const,
  },
];

function demoAllowed(): boolean {
  if (process.env.NODE_ENV === "production" && process.env.DEMO_MODE !== "true") {
    return false;
  }
  return process.env.NODE_ENV !== "production" || process.env.DEMO_MODE === "true";
}

export async function POST() {
  try {
    if (!demoAllowed()) {
      return NextResponse.json(
        { error: { code: "DEMO_DISABLED", message: "Demo accounts are disabled." } },
        { status: 403 },
      );
    }
    const accounts = [];
    for (const account of DEMO_ACCOUNTS) {
      let user = await findUserByEmail(account.email);
      if (!user) {
        const now = new Date().toISOString();
        user = await createUser({
          id: `user_${randomBytes(8).toString("hex")}`,
          email: account.email,
          passwordHash: await hashPassword(account.password),
          fullName: account.fullName,
          emailVerifiedAt: now,
          createdAt: now,
          updatedAt: now,
        });
      }
      assignProjectCargoRole(user.id, account.role);
      accounts.push({
        email: account.email,
        password: account.password,
        role: account.role,
        provisional: true,
      });
    }
    const commercial = accounts[0];
    const actor: Actor = {
      userId: "demo-settings",
      email: commercial.email,
      fullName: "Commercial Demo",
      role: "commercial",
    };
    updateAlertSettings(actor, {
      recipientEmails: accounts.map((account) => account.email),
    });
    return projectCargoJson({
      label: "Provisional demo accounts for the internal commercial and operations roles.",
      accounts,
    });
  } catch (error) {
    return projectCargoError(error);
  }
}
