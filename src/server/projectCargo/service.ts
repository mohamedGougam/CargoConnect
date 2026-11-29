import { randomBytes } from "crypto";
import {
  assertRole,
  FIELD_POLICY,
  MATCHING_NOTE,
  OPEN_DECISIONS,
  PROPOSED_RISK_RULES,
  ProjectCargoError,
} from "@/domain/projectCargo/policy";
import { buildTransportOptions } from "@/domain/projectCargo/matching";
import { applyEventToShipment, baselineSnapshot, buildHistory, historyToCsv } from "@/domain/projectCargo/monitoring";
import { buildRiskAssessment } from "@/domain/projectCargo/risks";
import type {
  ApprovalRecord,
  HistoryEntry,
  MonitorEvent,
  ProjectCargoAlert,
  ProjectCargoRequest,
  ProjectCargoRole,
  ProjectCargoShipment,
  TransportOption,
} from "@/domain/projectCargo/types";
import { loadPlanningCatalogue } from "./catalogue";
import { getProjectCargoState, mutateProjectCargoState } from "./store";

export interface Actor {
  userId: string;
  email: string;
  fullName: string;
  role: ProjectCargoRole;
}

export interface SaveRequestInput {
  description?: string;
  lengthM?: number | null;
  widthM?: number | null;
  heightM?: number | null;
  weightTons?: number | null;
  liftingOrHandling?: string | null;
  technicalConstraints?: string | null;
  customerReference?: string | null;
  originPortId?: string;
  destinationPortId?: string;
  requestedDeparture?: string | null;
  requestedArrival?: string | null;
}

const IDENTIFIER_NOTE =
  "CargoConnect demo shipment id. The client source-system identifier is an open decision.";

export function assignProjectCargoRole(userId: string, role: ProjectCargoRole): void {
  mutateProjectCargoState((state) => {
    state.roles[userId] = role;
  });
}

export function roleForUser(userId: string): ProjectCargoRole | null {
  return getProjectCargoState().roles[userId] ?? null;
}

export function saveProjectCargoRequest(actor: Actor, input: SaveRequestInput, now = new Date().toISOString()): ProjectCargoRequest {
  assertRole(actor.role, "request:write");
  const description = input.description?.trim() ?? "";
  const originPortId = input.originPortId?.trim() ?? "";
  const destinationPortId = input.destinationPortId?.trim() ?? "";
  const missing: string[] = [];
  if (!description) missing.push("description");
  if (input.weightTons == null || Number.isNaN(Number(input.weightTons))) missing.push("weightTons");
  if (!originPortId) missing.push("originPortId");
  if (!destinationPortId) missing.push("destinationPortId");
  if (originPortId && originPortId === destinationPortId) {
    throw new ProjectCargoError("INVALID_ROUTE", "Origin and destination must be different ports.");
  }
  if (missing.length) {
    throw new ProjectCargoError(
      "MISSING_FIELDS",
      `Proposed mandatory fields are incomplete: ${missing.join(", ")}. ${FIELD_POLICY.openDecision}`,
    );
  }

  const catalogue = loadPlanningCatalogue(now);
  const origin = catalogue.ports.find((port) => port.id === originPortId);
  const destination = catalogue.ports.find((port) => port.id === destinationPortId);
  if (!origin || !destination) {
    throw new ProjectCargoError(
      "UNKNOWN_PORT",
      "Origin or destination is not in the demonstration port catalogue.",
    );
  }

  const request: ProjectCargoRequest = {
    id: `pcr_${randomBytes(8).toString("hex")}`,
    ownerUserId: actor.userId,
    version: 1,
    status: "DRAFT",
    originPortId,
    destinationPortId,
    originName: origin.name,
    destinationName: destination.name,
    requestedDeparture: input.requestedDeparture ?? null,
    requestedArrival: input.requestedArrival ?? null,
    cargo: {
      description,
      lengthM: numberOrNull(input.lengthM),
      widthM: numberOrNull(input.widthM),
      heightM: numberOrNull(input.heightM),
      weightTons: Number(input.weightTons),
      liftingOrHandling: input.liftingOrHandling?.trim() || null,
      technicalConstraints: input.technicalConstraints?.trim() || null,
      customerReference: input.customerReference?.trim() || null,
    },
    fieldPolicy: FIELD_POLICY,
    matchingNote: MATCHING_NOTE,
    options: [],
    selectedOptionId: null,
    risks: [],
    proposedRiskRules: PROPOSED_RISK_RULES,
    approvals: [],
    shipmentId: null,
    catalogue: catalogue.provenance,
    createdAt: now,
    updatedAt: now,
  };

  mutateProjectCargoState((state) => {
    state.requests.push(request);
  });
  return presentRequest(request, actor);
}

export function compareProjectCargoRequest(actor: Actor, requestId: string, now = new Date().toISOString()): ProjectCargoRequest {
  assertRole(actor.role, "request:write");
  const current = requireOwnedRequest(actor, requestId);
  if (current.status === "AWARDED") {
    throw new ProjectCargoError("LOCKED", "This request is already awarded.");
  }
  const state = getProjectCargoState();
  const catalogue = loadPlanningCatalogue(now);
  const options = buildTransportOptions({
    request: current,
    vessels: catalogue.vessels,
    ports: catalogue.ports,
    contacts: catalogue.contacts,
    catalogue: catalogue.provenance,
    now,
    freshnessHours: state.settings.freshnessHours,
  });
  const next: ProjectCargoRequest = {
    ...current,
    version: current.version + 1,
    status: "COMPARED",
    options,
    selectedOptionId: options.some((option) => option.id === current.selectedOptionId)
      ? current.selectedOptionId
      : null,
    risks: [],
    catalogue: catalogue.provenance,
    updatedAt: now,
  };
  next.risks = buildRiskAssessment(next);
  replaceRequest(next);
  return presentRequest(next, actor);
}

export function selectProjectCargoOption(
  actor: Actor,
  requestId: string,
  optionId: string,
  now = new Date().toISOString(),
): ProjectCargoRequest {
  assertRole(actor.role, "request:write");
  const current = requireOwnedRequest(actor, requestId);
  const option = current.options.find((item) => item.id === optionId);
  if (!option) throw new ProjectCargoError("UNKNOWN_OPTION", "That option is not on this request.");
  if (!option.found || !option.vesselId) {
    throw new ProjectCargoError(
      "OPTION_NOT_SELECTABLE",
      "This class has no selectable vessel. The explanation stays on the comparison.",
    );
  }
  const next: ProjectCargoRequest = {
    ...current,
    version: current.version + 1,
    selectedOptionId: optionId,
    status: current.status === "APPROVED" || current.status === "REJECTED" ? "COMPARED" : current.status,
    updatedAt: now,
  };
  next.risks = buildRiskAssessment(next);
  replaceRequest(next);
  return presentRequest(next, actor);
}

export function approveProjectCargoRequest(
  actor: Actor,
  requestId: string,
  decision: "approve" | "reject",
  note: string | null,
  now = new Date().toISOString(),
): ProjectCargoRequest {
  assertRole(actor.role, "approval:write");
  const current = requireOwnedRequest(actor, requestId);
  if (!current.selectedOptionId) {
    throw new ProjectCargoError(
      "NOTHING_TO_APPROVE",
      "Select an option before recording a contractual decision. The rate, risk assessment and route are still only a recommendation.",
    );
  }
  if (current.options.length === 0) {
    throw new ProjectCargoError("NOT_COMPARED", "Compare options before approval.");
  }
  const approval: ApprovalRecord = {
    id: `apr_${randomBytes(6).toString("hex")}`,
    userId: actor.userId,
    userEmail: actor.email,
    decision,
    timestamp: now,
    reviewedVersion: current.version,
    note,
    covers: ["indicative_rate", "risk_assessment", "route_recommendation"],
  };
  const next: ProjectCargoRequest = {
    ...current,
    approvals: [...current.approvals, approval],
    status: decision === "approve" ? "APPROVED" : "REJECTED",
    updatedAt: now,
  };
  replaceRequest(next);
  return presentRequest(next, actor);
}

export function awardProjectCargoShipment(actor: Actor, requestId: string, now = new Date().toISOString()): ProjectCargoShipment {
  assertRole(actor.role, "shipment:award");
  const current = requireOwnedRequest(actor, requestId);
  if (current.shipmentId) {
    const existing = getProjectCargoState().shipments.find((item) => item.id === current.shipmentId);
    if (!existing) throw new ProjectCargoError("MISSING_SHIPMENT", "Award record is missing.");
    return presentShipment(existing, actor);
  }
  const approval = latestApproval(current);
  if (!approval || approval.decision !== "approve" || approval.reviewedVersion !== current.version) {
    throw new ProjectCargoError(
      "APPROVAL_REQUIRED",
      "An authorised commercial user must approve this version of the rate, risk assessment and route before award.",
      403,
    );
  }
  const option = current.options.find((item) => item.id === current.selectedOptionId);
  if (!option?.vesselId) {
    throw new ProjectCargoError("NO_OPTION", "Award needs a selected vessel option.");
  }

  const shipment: ProjectCargoShipment = {
    id: `shp_${randomBytes(8).toString("hex")}`,
    identifierNote: IDENTIFIER_NOTE,
    requestId: current.id,
    ownerUserId: current.ownerUserId,
    awardedByUserId: actor.userId,
    awardedAt: now,
    baseline: {
      requestId: current.id,
      requestVersion: current.version,
      option: structuredClone(option),
      originName: current.originName,
      destinationName: current.destinationName,
      agreedAt: now,
    },
    snapshot: baselineSnapshot(option, now),
    changes: [],
    riskChanges: [],
    processedEventIds: [],
  };

  mutateProjectCargoState((state) => {
    state.shipments.push(shipment);
    const request = state.requests.find((item) => item.id === current.id);
    if (request) {
      request.shipmentId = shipment.id;
      request.status = "AWARDED";
      request.updatedAt = now;
    }
    if (!state.settings.recipientUserIds.includes(actor.userId)) {
      state.settings.recipientUserIds.push(actor.userId);
    }
    if (!state.settings.recipientEmails.includes(actor.email)) {
      state.settings.recipientEmails.push(actor.email);
    }
  });
  return presentShipment(shipment, actor);
}

export function listProjectCargoRequests(actor: Actor): ProjectCargoRequest[] {
  assertRole(actor.role, "request:read");
  return getProjectCargoState()
    .requests.filter((request) => actor.role === "operations" || request.ownerUserId === actor.userId)
    .map((request) => presentRequest(request, actor));
}

export function getProjectCargoRequest(actor: Actor, requestId: string): ProjectCargoRequest {
  assertRole(actor.role, "request:read");
  const request = getProjectCargoState().requests.find((item) => item.id === requestId);
  if (!request) throw new ProjectCargoError("NOT_FOUND", "Request not found.", 404);
  if (actor.role === "commercial" && request.ownerUserId !== actor.userId) {
    throw new ProjectCargoError("FORBIDDEN", "This request belongs to another user.", 403);
  }
  return presentRequest(request, actor);
}

export function listProjectCargoShipments(actor: Actor): ProjectCargoShipment[] {
  assertRole(actor.role, "shipment:monitor");
  return getProjectCargoState()
    .shipments.filter((shipment) => actor.role === "operations" || shipment.ownerUserId === actor.userId)
    .map((shipment) => presentShipment(shipment, actor));
}

export function getProjectCargoShipment(actor: Actor, shipmentId: string): {
  shipment: ProjectCargoShipment;
  alerts: ProjectCargoAlert[];
} {
  assertRole(actor.role, "shipment:monitor");
  const shipment = requireVisibleShipment(actor, shipmentId);
  const alerts = alertsFor(shipment.id);
  return {
    shipment: presentShipment(shipment, actor),
    alerts: presentAlerts(alerts),
  };
}

export function replayProjectCargoEvent(
  actor: Actor,
  shipmentId: string,
  event: MonitorEvent,
  now = new Date().toISOString(),
): { shipment: ProjectCargoShipment; alerts: ProjectCargoAlert[]; duplicate: boolean } {
  assertRole(actor.role, "replay:write");
  if (event.source !== "demo_replay") {
    throw new ProjectCargoError(
      "REPLAY_ONLY",
      "This MVP accepts a labelled demo replay. A live provider event is not injected on demand.",
    );
  }
  if (!event.label.toLowerCase().includes("replay")) {
    throw new ProjectCargoError(
      "REPLAY_LABEL",
      "Replay events must say they are a replay so they stay separate from live data.",
    );
  }
  const current = requireVisibleShipment(actor, shipmentId);
  const settings = getProjectCargoState().settings;
  const result = applyEventToShipment({
    shipment: current,
    event: { ...event, source: "demo_replay" },
    settings,
    now,
  });
  if (!result.duplicate) {
    mutateProjectCargoState((state) => {
      const index = state.shipments.findIndex((item) => item.id === current.id);
      if (index >= 0) state.shipments[index] = result.shipment;
      state.alerts.push(...result.alerts);
    });
  }
  const alerts = alertsFor(current.id);
  return {
    shipment: presentShipment(result.duplicate ? current : result.shipment, actor),
    alerts: presentAlerts(result.duplicate ? alerts.filter((alert) => alert.eventId === event.eventId) : result.alerts),
    duplicate: result.duplicate,
  };
}

export function updateAlertSettings(
  actor: Actor,
  patch: Partial<Pick<AlertSettingsPatch, "etaThresholdHours" | "escalationAfterHours" | "freshnessHours" | "recipientEmails">>,
) {
  assertRole(actor.role, "alert:configure");
  mutateProjectCargoState((state) => {
    if (patch.etaThresholdHours != null) {
      if (patch.etaThresholdHours <= 0) {
        throw new ProjectCargoError("INVALID_THRESHOLD", "ETA threshold must be greater than zero.");
      }
      state.settings.etaThresholdHours = patch.etaThresholdHours;
    }
    if (patch.escalationAfterHours != null) {
      state.settings.escalationAfterHours = patch.escalationAfterHours;
    }
    if (patch.freshnessHours != null) {
      state.settings.freshnessHours = patch.freshnessHours;
    }
    if (patch.recipientEmails) {
      state.settings.recipientEmails = patch.recipientEmails.map((email) => email.trim()).filter(Boolean);
    }
    state.settings.provisional = true;
  });
  return getProjectCargoState().settings;
}

interface AlertSettingsPatch {
  etaThresholdHours: number;
  escalationAfterHours: number;
  freshnessHours: number;
  recipientEmails: string[];
}

export function exportShipmentHistory(
  actor: Actor,
  shipmentId: string,
  format: "json" | "csv",
): { format: "json" | "csv"; filename: string; body: string; entries: HistoryEntry[] } {
  assertRole(actor.role, "history:export");
  const shipment = requireVisibleShipment(actor, shipmentId);
  const entries = buildHistory(shipment, alertsFor(shipment.id));
  const filename = `${shipment.id}-history.${format}`;
  if (format === "csv") {
    return { format, filename, body: historyToCsv(entries), entries };
  }
  return {
    format,
    filename,
    entries,
    body: JSON.stringify(
      {
        shipmentId: shipment.id,
        identifierNote: shipment.identifierNote,
        retention:
          "Retention is an open decision. This file is the current demo history only.",
        entries,
      },
      null,
      2,
    ),
  };
}

export function projectCargoContext(actor: Actor | null) {
  const state = getProjectCargoState();
  return {
    role: actor?.role ?? null,
    openDecisions: OPEN_DECISIONS,
    backlog: [
      { id: "REQ-015", note: "Position refresh frequency is backlog. Last-known position is still shown." },
      { id: "REQ-016", note: "Carrier messaging is backlog." },
    ],
    settings: actor && actor.role === "commercial" ? state.settings : publicSettings(state.settings),
    fieldPolicy: FIELD_POLICY,
    matchingNote: MATCHING_NOTE,
  };
}

function publicSettings(settings: ReturnType<typeof getProjectCargoState>["settings"]) {
  return {
    provisional: settings.provisional,
    label: settings.label,
    etaThresholdHours: settings.etaThresholdHours,
    channel: settings.channel,
    escalationAfterHours: settings.escalationAfterHours,
    freshnessHours: settings.freshnessHours,
  };
}

function requireOwnedRequest(actor: Actor, requestId: string): ProjectCargoRequest {
  const request = getProjectCargoState().requests.find((item) => item.id === requestId);
  if (!request) throw new ProjectCargoError("NOT_FOUND", "Request not found.", 404);
  if (request.ownerUserId !== actor.userId) {
    throw new ProjectCargoError("FORBIDDEN", "This request belongs to another user.", 403);
  }
  return request;
}

function requireVisibleShipment(actor: Actor, shipmentId: string): ProjectCargoShipment {
  const shipment = getProjectCargoState().shipments.find((item) => item.id === shipmentId);
  if (!shipment) throw new ProjectCargoError("NOT_FOUND", "Shipment not found.", 404);
  if (actor.role === "commercial" && shipment.ownerUserId !== actor.userId) {
    throw new ProjectCargoError("FORBIDDEN", "This shipment belongs to another user.", 403);
  }
  return shipment;
}

function replaceRequest(next: ProjectCargoRequest): void {
  mutateProjectCargoState((state) => {
    const index = state.requests.findIndex((item) => item.id === next.id);
    if (index >= 0) state.requests[index] = next;
  });
}

function latestApproval(request: ProjectCargoRequest): ApprovalRecord | null {
  return request.approvals[request.approvals.length - 1] ?? null;
}

function alertsFor(shipmentId: string): ProjectCargoAlert[] {
  return getProjectCargoState().alerts.filter((alert) => alert.shipmentId === shipmentId);
}

function presentRequest(request: ProjectCargoRequest, actor: Actor): ProjectCargoRequest {
  if (actor.role === "commercial") return request;
  assertRole(actor.role, "request:read");
  return {
    ...request,
    cargo: {
      description: "Restricted",
      lengthM: null,
      widthM: null,
      heightM: null,
      weightTons: null,
      liftingOrHandling: null,
      technicalConstraints: null,
      customerReference: null,
    },
    options: request.options.map((option) =>
      redactCargoNarrative(stripOptionPricing(option)),
    ),
    risks: request.risks
      .filter((risk) => risk.factor === "schedule" || risk.factor === "route" || risk.factor === "weather")
      .map((risk) => ({
        ...risk,
        evidence:
          risk.factor === "schedule"
            ? "Schedule evidence is available. Cargo particulars are restricted."
            : risk.evidence,
      })),
  };
}

function presentShipment(shipment: ProjectCargoShipment, actor: Actor): ProjectCargoShipment {
  if (actor.role === "commercial") return shipment;
  return {
    ...shipment,
    baseline: {
      ...shipment.baseline,
      option: redactCargoNarrative(stripOptionPricing(shipment.baseline.option)),
    },
  };
}

function redactCargoNarrative(option: TransportOption): TransportOption {
  return {
    ...option,
    fitExplanation: "Cargo fit detail is restricted to the commercial role.",
    uncertainty: option.uncertainty
      ? "Some compatibility details are restricted to the commercial role."
      : null,
    suitability: {
      state: option.suitability.state,
      evidence: "Cargo suitability detail is restricted to the commercial role.",
    },
  };
}

function stripOptionPricing(option: TransportOption): TransportOption {
  return {
    ...option,
    freight: {
      status: "unavailable",
      amount: null,
      currency: null,
      assumptions: "Pricing is restricted to the commercial role.",
      timestamp: null,
      carrierConfirmationRequired: true,
      carrierRoute: {
        status: "unavailable",
        organizationName: null,
        contactType: null,
        url: null,
        email: null,
        sourceUrl: null,
        verifiedAt: null,
        note: "Carrier contact details are restricted to the commercial role.",
      },
    },
  };
}

function presentAlerts(alerts: ProjectCargoAlert[]): ProjectCargoAlert[] {
  return alerts;
}

function numberOrNull(value: number | null | undefined): number | null {
  if (value == null || Number.isNaN(Number(value))) return null;
  return Number(value);
}

export function cataloguePorts() {
  return loadPlanningCatalogue().ports.map((port) => ({
    id: port.id,
    name: port.name,
    country: port.country,
  }));
}
