import { actorFromSession, projectCargoError, projectCargoJson } from "@/server/projectCargo/http";
import { getProjectCargoShipment, replayProjectCargoEvent } from "@/server/projectCargo/service";
import type { MonitorEvent } from "@/domain/projectCargo/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await actorFromSession();
    const { id } = await context.params;
    return projectCargoJson(getProjectCargoShipment(actor, id));
  } catch (error) {
    return projectCargoError(error);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await actorFromSession();
    const { id } = await context.params;
    const body = (await request.json()) as { action?: string; event?: MonitorEvent };
    if (body.action !== "replay" || !body.event) {
      return projectCargoJson(
        { error: { code: "UNKNOWN_ACTION", message: "Expected a replay event" } },
        400,
      );
    }
    return projectCargoJson(replayProjectCargoEvent(actor, id, body.event));
  } catch (error) {
    return projectCargoError(error);
  }
}
