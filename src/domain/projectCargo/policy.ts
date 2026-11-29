import type { FieldPolicy, ProjectCargoAction, ProjectCargoRole, ProposedRiskRule } from "./types";

export const FIELD_POLICY: FieldPolicy = {
  openDecision:
    "Mandatory cargo and technical fields are not confirmed. The demo treats description, weight, origin and destination as required, and asks an expert to confirm dimensions, weight and lifting or handling needs.",
  proposedMandatory: ["description", "weightTons", "originPortId", "destinationPortId"],
  expertConfirmationRequired: [
    "lengthM",
    "widthM",
    "heightM",
    "weightTons",
    "liftingOrHandling",
    "technicalConstraints",
    "proposedMandatorySet",
  ],
};

export const MATCHING_NOTE =
  "Proposed matching rules, pending expert confirmation. Bulk uses AIS type bulk_carrier. Heavy-lift candidates use AIS type multipurpose, because the feed has no heavy-lift class or crane data. Conventional uses general cargo, container or ro-ro. Suitability, commercial availability and carrier confirmation are recorded as separate facts. Availability is never inferred from a position.";

export const PROPOSED_RISK_RULES: ProposedRiskRule[] = [
  {
    id: "R1",
    text: "A missing schedule, or an ETA that is only a reported position field, is a medium schedule risk until a carrier confirms it.",
    validationStatus: "proposed_pending_expert",
  },
  {
    id: "R2",
    text: "A demonstration or corridor route is not an agreed passage. Route risk stays at least medium until the carrier confirms the route.",
    validationStatus: "proposed_pending_expert",
  },
  {
    id: "R3",
    text: "Lifting or handling needs without verified gear data are a high execution risk.",
    validationStatus: "proposed_pending_expert",
  },
  {
    id: "R4",
    text: "Weight above a known capacity figure is a high execution risk. Weight with no capacity figure is a medium execution risk.",
    validationStatus: "proposed_pending_expert",
  },
  {
    id: "R5",
    text: "With no weather feed connected, weather disruption is reported as unavailable rather than as a clear condition.",
    validationStatus: "proposed_pending_expert",
  },
  {
    id: "R6",
    text: "An unavailable freight estimate is a high commercial risk for any offer. It cannot be used as a contractual rate.",
    validationStatus: "proposed_pending_expert",
  },
];

export const OPEN_DECISIONS: { topic: string; status: string }[] = [
  {
    topic: "Mandatory cargo fields",
    status: FIELD_POLICY.openDecision,
  },
  {
    topic: "Vessel matching and authoritative sources",
    status: MATCHING_NOTE,
  },
  {
    topic: "Provider coverage and licensing",
    status:
      "Option matching uses the demonstration catalogue. Live AIS, schedules, port-call feeds, weather and freight rates are not licensed production sources in this build.",
  },
  {
    topic: "Freight estimate validity",
    status:
      "No rate source is connected, so estimates stay unavailable. Currency, method and validity period are not defined.",
  },
  {
    topic: "Shipment identifiers",
    status:
      "Shipments use a CargoConnect demo id. The client source system for the contractual shipment id is not agreed.",
  },
  {
    topic: "Freshness",
    status:
      "Demo freshness window is 24 hours and is provisional. Acceptable latency for live positions is not agreed. Daily or near-real-time refresh (REQ-015) stays in the backlog.",
  },
  {
    topic: "Alert thresholds and recipients",
    status:
      "In-app alerts, a 24 hour ETA threshold, and escalation after 12 hours are provisional demo settings.",
  },
  {
    topic: "Approval roles",
    status:
      "Demo assumption: only the commercial role may approve a rate, risk assessment or route for a contractual decision. Final roles are not agreed.",
  },
  {
    topic: "Export format and retention",
    status:
      "MVP export is JSON and CSV of the current history. Retention period is not agreed.",
  },
];

const COMMERCIAL_ALLOWED: ProjectCargoAction[] = [
  "request:write",
  "request:read",
  "pricing:read",
  "customer:read",
  "cargo:read",
  "approval:write",
  "shipment:award",
  "shipment:monitor",
  "alert:configure",
  "history:export",
  "replay:write",
];

const OPERATIONS_ALLOWED: ProjectCargoAction[] = [
  "request:read",
  "shipment:monitor",
  "history:export",
  "replay:write",
];

export function roleAllows(role: ProjectCargoRole, action: ProjectCargoAction): boolean {
  const list = role === "commercial" ? COMMERCIAL_ALLOWED : OPERATIONS_ALLOWED;
  return list.includes(action);
}

export function assertRole(role: ProjectCargoRole, action: ProjectCargoAction): void {
  if (!roleAllows(role, action)) {
    throw new ProjectCargoError(
      "FORBIDDEN",
      `The ${role} role cannot ${action}.`,
      403,
    );
  }
}

export class ProjectCargoError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status = 400) {
    super(message);
    this.name = "ProjectCargoError";
    this.code = code;
    this.status = status;
  }
}

export const DEFAULT_ALERT_SETTINGS = {
  provisional: true as const,
  label:
    "Provisional demo settings. ETA threshold, channel, recipients and escalation are an open client decision.",
  etaThresholdHours: 24,
  channel: "in_app" as const,
  recipientUserIds: [] as string[],
  recipientEmails: [] as string[],
  escalationAfterHours: 12,
  freshnessHours: 24,
};

export const BACKLOG = [
  {
    id: "REQ-015",
    title: "Daily or near-real-time position refresh",
    note: "Not in this MVP. The shipment view still shows last-known position and freshness.",
  },
  {
    id: "REQ-016",
    title: "Carrier messaging",
    note: "Not in this MVP. Carrier confirmation stays a verified contact route, not an in-app conversation.",
  },
];
