/**
 * DEMO_MODE only: pause or resume the server AISStream socket.
 * Used to verify disconnected / last-known map status. Never returns secrets.
 */
import { NextResponse } from "next/server";
import {
  pauseAisIngest,
  resumeAisIngest,
  getAisIngestDiagnostics,
} from "@/server/maritime/ais/ingest";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if ((process.env.DEMO_MODE ?? "").trim().toLowerCase() !== "true") {
    return NextResponse.json({ error: "DEMO_MODE required" }, { status: 404 });
  }

  let action = "";
  try {
    const body = (await request.json()) as { action?: string };
    action = (body.action ?? "").trim();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (action === "disconnect") {
    pauseAisIngest();
  } else if (action === "reconnect") {
    await resumeAisIngest();
  } else {
    return NextResponse.json(
      { error: "Expected action disconnect or reconnect" },
      { status: 400 },
    );
  }

  const diag = getAisIngestDiagnostics();
  return NextResponse.json({
    action,
    connectionState: diag.connectionState,
    lastMessageAt: diag.lastMessageAt,
    vesselsWithPosition: diag.vesselsWithPosition,
  });
}
