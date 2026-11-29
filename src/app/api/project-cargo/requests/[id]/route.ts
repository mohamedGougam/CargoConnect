import { actorFromSession, projectCargoError, projectCargoJson } from "@/server/projectCargo/http";
import {
  approveProjectCargoRequest,
  awardProjectCargoShipment,
  compareProjectCargoRequest,
  getProjectCargoRequest,
  selectProjectCargoOption,
} from "@/server/projectCargo/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await actorFromSession();
    const { id } = await context.params;
    return projectCargoJson({ request: getProjectCargoRequest(actor, id) });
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
    const body = (await request.json()) as {
      action?: string;
      optionId?: string;
      decision?: "approve" | "reject";
      note?: string | null;
    };
    if (body.action === "compare") {
      return projectCargoJson({ request: compareProjectCargoRequest(actor, id) });
    }
    if (body.action === "select") {
      if (!body.optionId) {
        return projectCargoJson({ error: { code: "MISSING_OPTION", message: "optionId is required" } }, 400);
      }
      return projectCargoJson({
        request: selectProjectCargoOption(actor, id, body.optionId),
      });
    }
    if (body.action === "approve") {
      if (body.decision !== "approve" && body.decision !== "reject") {
        return projectCargoJson(
          { error: { code: "MISSING_DECISION", message: "decision must be approve or reject" } },
          400,
        );
      }
      return projectCargoJson({
        request: approveProjectCargoRequest(actor, id, body.decision, body.note ?? null),
      });
    }
    if (body.action === "award") {
      const shipment = awardProjectCargoShipment(actor, id);
      return projectCargoJson({ shipment, request: getProjectCargoRequest(actor, id) });
    }
    return projectCargoJson(
      { error: { code: "UNKNOWN_ACTION", message: "Unsupported action" } },
      400,
    );
  } catch (error) {
    return projectCargoError(error);
  }
}
