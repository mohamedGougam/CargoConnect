import type {
  AlertSettings,
  ChangeRecord,
  Freshness,
  HistoryEntry,
  MonitorEvent,
  MonitorSnapshot,
  ProjectCargoAlert,
  ProjectCargoShipment,
  RiskChangeRecord,
  TransportOption,
} from "./types";
import { freshnessFor } from "./matching";

export function baselineSnapshot(option: TransportOption, agreedAt: string): MonitorSnapshot {
  return {
    position: null,
    positionTimestamp: null,
    positionSource: null,
    positionFreshness: "unavailable",
    routeLabel: option.routeSummary,
    destination: option.destination,
    nextPort: option.plannedPortCalls.find((call) => call.role === "requested_discharge")?.name ?? option.destination,
    eta: option.schedule.reportedEta,
    portCalls: option.plannedPortCalls.map((call) => `${call.role}: ${call.name}`),
    updatedAt: agreedAt,
    source: "agreed plan at award",
    freshness: "uncertain",
    uncertain: true,
  };
}

export function applyEventToShipment(input: {
  shipment: ProjectCargoShipment;
  event: MonitorEvent;
  settings: AlertSettings;
  now: string;
}): {
  shipment: ProjectCargoShipment;
  alerts: ProjectCargoAlert[];
  duplicate: boolean;
} {
  const { shipment, event, settings } = input;
  if (shipment.processedEventIds.includes(event.eventId)) {
    return { shipment, alerts: [], duplicate: true };
  }

  const previous = shipment.snapshot;
  const source = event.source === "demo_replay"
    ? `demo_replay — ${event.label}`
    : event.source;

  const next: MonitorSnapshot = {
    position: event.position ?? previous.position,
    positionTimestamp: event.position ? event.observedAt : previous.positionTimestamp,
    positionSource: event.position ? source : previous.positionSource,
    positionFreshness: event.position
      ? freshnessFor(event.observedAt, input.now, settings.freshnessHours, event.source)
      : previous.positionFreshness,
    routeLabel: event.routeLabel ?? previous.routeLabel,
    destination: event.destination ?? previous.destination,
    nextPort: event.nextPort ?? previous.nextPort,
    eta: event.eta !== undefined ? event.eta : previous.eta,
    portCalls: event.portCalls ?? previous.portCalls,
    updatedAt: event.observedAt,
    source,
    freshness: freshnessFor(event.observedAt, input.now, settings.freshnessHours, event.source),
    uncertain: event.source === "demo_replay" || event.source !== "live_observation",
  };

  const changes: ChangeRecord[] = [];
  pushChange(changes, shipment, "eta", previous.eta, next.eta, event, source);
  pushChange(changes, shipment, "route", previous.routeLabel, next.routeLabel, event, source);
  pushChange(changes, shipment, "destination", previous.destination, next.destination, event, source);
  pushChange(
    changes,
    shipment,
    "port_calls",
    previous.portCalls.join(" | "),
    next.portCalls.join(" | "),
    event,
    source,
  );
  if (event.position) {
    const positionValue = `${event.position.latitude.toFixed(4)}, ${event.position.longitude.toFixed(4)}`;
    const previousPosition = previous.position
      ? `${previous.position.latitude.toFixed(4)}, ${previous.position.longitude.toFixed(4)}`
      : null;
    if (previousPosition !== positionValue) {
      changes.push({
        id: `chg_${event.eventId}_position`,
        field: "position",
        previousValue: previousPosition,
        newValue: positionValue,
        baselineValue: null,
        timestamp: event.observedAt,
        source,
        againstPlan: "The agreed plan has no position fix. This is a last-known position, not a contractual waypoint.",
      });
    }
  }

  const riskChanges: RiskChangeRecord[] = [];
  if (event.kind === "weather") {
    riskChanges.push({
      id: `rchg_${event.eventId}`,
      timestamp: event.observedAt,
      source,
      summary: event.weatherSummary?.trim() || "Weather disruption reported without a detail.",
      severity: "HIGH",
    });
  }

  const alerts = buildAlerts({
    shipment,
    event,
    settings,
    previousEta: previous.eta,
    nextEta: next.eta,
    source,
  });

  return {
    duplicate: false,
    alerts,
    shipment: {
      ...shipment,
      snapshot: next,
      changes: [...shipment.changes, ...changes],
      riskChanges: [...shipment.riskChanges, ...riskChanges],
      processedEventIds: [...shipment.processedEventIds, event.eventId],
    },
  };
}

function pushChange(
  changes: ChangeRecord[],
  shipment: ProjectCargoShipment,
  field: ChangeRecord["field"],
  previousValue: string | null,
  newValue: string | null,
  event: MonitorEvent,
  source: string,
) {
  if ((previousValue ?? "") === (newValue ?? "")) return;
  const baselineValue = baselineFor(shipment, field);
  const againstPlan =
    baselineValue != null && baselineValue !== (newValue ?? "")
      ? `Differs from the agreed plan (${baselineValue}).`
      : baselineValue != null
        ? "Matches the agreed plan."
        : null;
  changes.push({
    id: `chg_${event.eventId}_${field}`,
    field,
    previousValue,
    newValue,
    baselineValue,
    timestamp: event.observedAt,
    source,
    againstPlan,
  });
}

function baselineFor(shipment: ProjectCargoShipment, field: ChangeRecord["field"]): string | null {
  const option = shipment.baseline.option;
  if (field === "eta") return option.schedule.reportedEta;
  if (field === "route") return option.routeSummary;
  if (field === "destination") return option.destination;
  if (field === "port_calls") {
    return option.plannedPortCalls.map((call) => `${call.role}: ${call.name}`).join(" | ");
  }
  return null;
}

function buildAlerts(input: {
  shipment: ProjectCargoShipment;
  event: MonitorEvent;
  settings: AlertSettings;
  previousEta: string | null;
  nextEta: string | null;
  source: string;
}): ProjectCargoAlert[] {
  const { event, settings, shipment } = input;
  const recipients = settings.recipientEmails.length
    ? settings.recipientEmails
    : settings.recipientUserIds;
  const alerts: ProjectCargoAlert[] = [];

  const delta = etaDeltaHours(input.previousEta, input.nextEta);
  if (delta != null && Math.abs(delta) >= settings.etaThresholdHours) {
    alerts.push(
      makeAlert({
        shipmentId: shipment.id,
        event,
        settings,
        recipients,
        kind: "eta_change",
        summary: `ETA moved by ${delta.toFixed(1)} hours (threshold ${settings.etaThresholdHours} h). Source: ${input.source}.`,
        thresholdHours: settings.etaThresholdHours,
      }),
    );
  }

  if (event.kind === "port_arrival") {
    alerts.push(
      makeAlert({
        shipmentId: shipment.id,
        event,
        settings,
        recipients,
        kind: "port_arrival",
        summary: `Port arrival recorded${event.nextPort ? ` at ${event.nextPort}` : ""}. Source: ${input.source}.`,
        thresholdHours: null,
      }),
    );
  }

  if (event.kind === "weather") {
    alerts.push(
      makeAlert({
        shipmentId: shipment.id,
        event,
        settings,
        recipients,
        kind: "weather",
        summary: `Weather disruption: ${event.weatherSummary?.trim() || "detail unavailable"}. Source: ${input.source}.`,
        thresholdHours: null,
      }),
    );
  }

  return alerts;
}

function makeAlert(input: {
  shipmentId: string;
  event: MonitorEvent;
  settings: AlertSettings;
  recipients: string[];
  kind: ProjectCargoAlert["kind"];
  summary: string;
  thresholdHours: number | null;
}): ProjectCargoAlert {
  return {
    id: `alrt_${input.event.eventId}_${input.kind}`,
    shipmentId: input.shipmentId,
    eventId: input.event.eventId,
    kind: input.kind,
    dedupKey: `${input.shipmentId}:${input.event.eventId}:${input.kind}`,
    channel: "in_app",
    recipients: input.recipients,
    summary: input.summary,
    createdAt: input.event.observedAt,
    thresholdHours: input.thresholdHours,
    provisionalSettings: true,
    escalatesAfterHours: input.settings.escalationAfterHours,
    acknowledgedAt: null,
  };
}

export function etaDeltaHours(previous: string | null, next: string | null): number | null {
  if (!previous || !next) return null;
  const a = Date.parse(previous);
  const b = Date.parse(next);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return (b - a) / (60 * 60 * 1000);
}

export function buildHistory(shipment: ProjectCargoShipment, alerts: ProjectCargoAlert[]): HistoryEntry[] {
  const entries: HistoryEntry[] = [
    {
      at: shipment.awardedAt,
      kind: "award",
      summary: `Contract award linked ${shipment.baseline.option.vesselName ?? "no vessel"} on ${shipment.baseline.originName} → ${shipment.baseline.destinationName}.`,
      source: "commercial award",
    },
  ];
  for (const change of shipment.changes) {
    entries.push({
      at: change.timestamp,
      kind: "change",
      summary: `${change.field} changed${change.againstPlan ? `. ${change.againstPlan}` : ""}`,
      source: change.source,
      previousValue: change.previousValue,
      newValue: change.newValue,
      baselineValue: change.baselineValue,
    });
  }
  for (const risk of shipment.riskChanges) {
    entries.push({
      at: risk.timestamp,
      kind: "risk",
      summary: risk.summary,
      source: risk.source,
    });
  }
  for (const alert of alerts) {
    entries.push({
      at: alert.createdAt,
      kind: "alert",
      summary: alert.summary,
      source: `in-app alert ${alert.kind}`,
    });
  }
  return entries.sort((a, b) => a.at.localeCompare(b.at) || a.kind.localeCompare(b.kind));
}

export function historyToCsv(entries: HistoryEntry[]): string {
  const header = ["at", "kind", "source", "summary", "previous", "new", "baseline"];
  const lines = [header.join(",")];
  for (const entry of entries) {
    lines.push(
      [
        entry.at,
        entry.kind,
        entry.source,
        entry.summary,
        entry.previousValue ?? "",
        entry.newValue ?? "",
        entry.baselineValue ?? "",
      ]
        .map(csvCell)
        .join(","),
    );
  }
  return lines.join("\n");
}

function csvCell(value: string): string {
  if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}
