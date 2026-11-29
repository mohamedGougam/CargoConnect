import { actorFromSession, projectCargoError } from "@/server/projectCargo/http";
import { exportShipmentHistory } from "@/server/projectCargo/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await actorFromSession();
    const { id } = await context.params;
    const format = new URL(request.url).searchParams.get("format") === "csv" ? "csv" : "json";
    const exported = exportShipmentHistory(actor, id, format);
    return new Response(exported.body, {
      status: 200,
      headers: {
        "Content-Type": format === "csv" ? "text/csv; charset=utf-8" : "application/json",
        "Content-Disposition": `attachment; filename="${exported.filename}"`,
      },
    });
  } catch (error) {
    return projectCargoError(error);
  }
}
