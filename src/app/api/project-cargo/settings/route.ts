import { actorFromSession, projectCargoError, projectCargoJson } from "@/server/projectCargo/http";
import { projectCargoContext, updateAlertSettings } from "@/server/projectCargo/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const actor = await actorFromSession();
    return projectCargoJson(projectCargoContext(actor));
  } catch (error) {
    return projectCargoError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const actor = await actorFromSession();
    const body = (await request.json()) as {
      etaThresholdHours?: number;
      escalationAfterHours?: number;
      freshnessHours?: number;
      recipientEmails?: string[];
    };
    const settings = updateAlertSettings(actor, body);
    return projectCargoJson({ settings });
  } catch (error) {
    return projectCargoError(error);
  }
}
