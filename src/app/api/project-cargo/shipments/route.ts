import { actorFromSession, projectCargoError, projectCargoJson } from "@/server/projectCargo/http";
import { listProjectCargoShipments } from "@/server/projectCargo/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const actor = await actorFromSession();
    return projectCargoJson({ shipments: listProjectCargoShipments(actor) });
  } catch (error) {
    return projectCargoError(error);
  }
}
