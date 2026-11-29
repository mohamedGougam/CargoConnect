import { projectCargoError, projectCargoJson, actorFromSession } from "@/server/projectCargo/http";
import {
  listProjectCargoRequests,
  saveProjectCargoRequest,
  type SaveRequestInput,
} from "@/server/projectCargo/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const actor = await actorFromSession();
    return projectCargoJson({ requests: listProjectCargoRequests(actor) });
  } catch (error) {
    return projectCargoError(error);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await actorFromSession();
    const body = (await request.json()) as SaveRequestInput;
    const saved = saveProjectCargoRequest(actor, body);
    return projectCargoJson({ request: saved }, 201);
  } catch (error) {
    return projectCargoError(error);
  }
}
