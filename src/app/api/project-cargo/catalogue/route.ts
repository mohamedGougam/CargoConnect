import { projectCargoError, projectCargoJson } from "@/server/projectCargo/http";
import { cataloguePorts } from "@/server/projectCargo/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return projectCargoJson({
      ports: cataloguePorts(),
      catalogue:
        "Demonstration ports used by the map. Not a licensed global schedule feed.",
    });
  } catch (error) {
    return projectCargoError(error);
  }
}
