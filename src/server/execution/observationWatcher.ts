import { getRepositories } from "@/server/commercial/repos";
import { newId } from "@/server/commercial/repos/memory";
import {
  ensureAisIngestStarted,
  getVesselSnapshot,
  getAisIngestDiagnostics,
} from "@/server/maritime/ais/ingest";
import { getVesselStateStore } from "@/server/maritime/store/VesselStateStore";
import { vesselStateToUiVessel } from "@/server/maritime/ais/toUiVessel";
import {
  getExecutionAisFixture,
} from "@/server/execution/aisFixtures";
import {
  ingestVesselObservation,
  vesselToObservationInput,
} from "@/server/execution/observeVessel";
import { isMeaningfulObservationChange } from "@/server/execution/meaningfulChange";
import { getMaritimeServerConfig } from "@/server/maritime/config";
import { evaluateShipmentExceptions } from "@/server/exceptions/evaluateExceptions";
import type { ShipmentExecution } from "@/domain/commercial/types";
import type { Vessel } from "@/domain/models";

export interface WatcherRunSummary {
  activeExecutions: number;
  matchedVessels: number;
  observationsIngested: number;
  observationsSkipped: number;
  exceptionsCreated: number;
  exceptionsUpdated: number;
  exceptionsAutoResolved: number;
  providerAvailable: boolean;
  providerNote: string;
  errors: string[];
}

export type ObservationOutcome = "ingested" | "skipped" | "unmatched";

const BACKGROUND_MONITORING_NOTE =
  "Continuous background monitoring is unavailable while CargoConnect is sleeping. A position check runs only when you request it and the application is awake.";

interface ObservationContext {
  snapshotVessels: Vessel[];
  providerAvailable: boolean;
}

async function loadObservationContext(): Promise<{
  context: ObservationContext;
  providerNote: string;
  errors: string[];
}> {
  const errors: string[] = [];
  const config = getMaritimeServerConfig();
  const providerNote = config.canConnectAis
    ? "Development AIS feed (AISStream) — not a licensed commercial tracking product unless rights are confirmed."
    : "Live AIS ingest disabled or unavailable; using cache/fixtures when present.";

  try {
    await ensureAisIngestStarted();
  } catch (err) {
    errors.push(err instanceof Error ? err.message : "AIS ingest start failed");
  }

  const diagnostics = getAisIngestDiagnostics();
  const providerAvailable =
    diagnostics.connectionState === "connected" ||
    diagnostics.vesselsInCache > 0;

  let snapshotVessels = getVesselSnapshot({ freshness: "all" });
  if (snapshotVessels.length === 0) {
    const store = getVesselStateStore();
    snapshotVessels = store
      .list()
      .map((s) => vesselStateToUiVessel(s))
      .filter((v): v is NonNullable<typeof v> => Boolean(v));
  }

  return {
    context: { snapshotVessels, providerAvailable },
    providerNote,
    errors,
  };
}

async function observeExecution(
  execution: ShipmentExecution,
  context: ObservationContext,
): Promise<ObservationOutcome> {
  const repos = getRepositories();
  let vessel =
    (execution.vesselMmsi
      ? context.snapshotVessels.find((v) => v.mmsi === execution.vesselMmsi)
      : undefined) ??
    (execution.vesselImo
      ? context.snapshotVessels.find((v) => v.imo === execution.vesselImo)
      : undefined) ??
    getExecutionAisFixture(execution.id);

  if (!vessel && execution.vesselMmsi) {
    const state = getVesselStateStore().get(execution.vesselMmsi);
    vessel = state ? vesselStateToUiVessel(state) ?? undefined : undefined;
  }

  if (!vessel) return "unmatched";

  const booking = await repos.bookings.get(execution.bookingId);
  const observation = vesselToObservationInput(
    vessel,
    context.providerAvailable ? "maritime_provider" : "ais_fixture",
  );

  const previous = await repos.shipmentObservations.getLatest(execution.id);
  if (!isMeaningfulObservationChange({ previous, next: observation })) {
    return "skipped";
  }

  await ingestVesselObservation({
    execution,
    observation,
    bookingCommercialRequestId: booking?.commercialRequestId ?? null,
    userId: execution.userId,
  });

  await repos.audits.append({
    id: newId("audit"),
    commercialRequestId: booking?.commercialRequestId ?? null,
    userId: execution.userId,
    eventType: "LIVE_AIS_OBSERVATION_INGESTED",
    metadata: {
      executionId: execution.id,
      mmsi: execution.vesselMmsi,
      observedAt: observation.observedAt,
    },
    createdAt: new Date().toISOString(),
  });

  return "ingested";
}

/**
 * On-demand check for the signed-in owner of one shipment.
 * Does not scan other customers' executions.
 */
export async function observeOwnedShipment(input: {
  bookingId: string;
  userId: string;
}): Promise<
  | {
      ok: true;
      outcome: ObservationOutcome | "idle";
      message: string;
      backgroundMonitoring: string;
    }
  | { ok: false; error: string; status: number }
> {
  const repos = getRepositories();
  const booking =
    (await repos.bookings.get(input.bookingId)) ??
    (await repos.bookings.getByReference(input.bookingId));
  if (!booking || booking.userId !== input.userId) {
    return { ok: false, error: "Not found", status: 404 };
  }
  const execution = await repos.shipmentExecutions.getForBooking(booking.id);
  if (!execution) {
    return { ok: false, error: "No execution", status: 409 };
  }
  if (execution.status === "COMPLETED" || !(execution.vesselMmsi || execution.vesselImo)) {
    return {
      ok: true,
      outcome: "idle",
      message: "This shipment has no active vessel to check.",
      backgroundMonitoring: BACKGROUND_MONITORING_NOTE,
    };
  }

  const loaded = await loadObservationContext();
  const outcome = await observeExecution(execution, loaded.context);
  try {
    await evaluateShipmentExceptions({ executionId: execution.id });
  } catch {
    // The position result still stands if exception evaluation fails.
  }

  const message =
    outcome === "ingested"
      ? "Position check saved."
      : outcome === "skipped"
        ? "The latest position is already recorded."
        : "No current position is available for this shipment.";

  return {
    ok: true,
    outcome,
    message,
    backgroundMonitoring: BACKGROUND_MONITORING_NOTE,
  };
}

/**
 * Shared maritime snapshot → match active executions → meaningful ingest.
 * Provider-independent; fixtures used when live cache empty (tests/dev).
 */
export async function runShipmentObservationWatcher(): Promise<WatcherRunSummary> {
  const repos = getRepositories();
  const summary: WatcherRunSummary = {
    activeExecutions: 0,
    matchedVessels: 0,
    observationsIngested: 0,
    observationsSkipped: 0,
    exceptionsCreated: 0,
    exceptionsUpdated: 0,
    exceptionsAutoResolved: 0,
    providerAvailable: false,
    providerNote: "",
    errors: [],
  };

  const loaded = await loadObservationContext();
  summary.providerNote = loaded.providerNote;
  summary.providerAvailable = loaded.context.providerAvailable;
  summary.errors.push(...loaded.errors);

  const active = await repos.shipmentExecutions.listActiveForWatcher();
  summary.activeExecutions = active.length;

  for (const execution of active) {
    try {
      const outcome = await observeExecution(execution, loaded.context);
      if (outcome === "unmatched") continue;
      summary.matchedVessels += 1;
      if (outcome === "skipped") summary.observationsSkipped += 1;
      if (outcome === "ingested") summary.observationsIngested += 1;
    } catch (err) {
      summary.errors.push(
        `${execution.id}: ${err instanceof Error ? err.message : "ingest failed"}`,
      );
    }
  }

  // Evaluate exceptions after shared ingest pass (including executions with no new obs)
  for (const execution of active) {
    try {
      const ex = await evaluateShipmentExceptions({
        executionId: execution.id,
      });
      summary.exceptionsCreated += ex.created;
      summary.exceptionsUpdated += ex.updated;
      summary.exceptionsAutoResolved += ex.autoResolved;
    } catch (err) {
      summary.errors.push(
        `${execution.id}: exceptions ${err instanceof Error ? err.message : "failed"}`,
      );
    }
  }

  return summary;
}
