/**
 * Project-cargo planning and in-transit monitoring.
 * Proposed rules are labelled for expert confirmation. Missing provider
 * data stays unavailable — this module does not invent rates or fixtures.
 */

export type ProjectCargoRole = "commercial" | "operations";

export type ProjectCargoAction =
  | "request:write"
  | "request:read"
  | "pricing:read"
  | "customer:read"
  | "cargo:read"
  | "approval:write"
  | "shipment:award"
  | "shipment:monitor"
  | "alert:configure"
  | "history:export"
  | "replay:write";

export type TransportMode = "bulk" | "heavy_lift" | "conventional";

export type FactState = "supported" | "uncertain" | "not_supported" | "unconfirmed";

export type Freshness = "fresh" | "stale" | "uncertain" | "unavailable";

export type RiskSeverity = "INFO" | "MEDIUM" | "HIGH";

export interface Fact {
  state: FactState;
  evidence: string;
}

export interface FieldPolicy {
  /** Open client decision — not an agreed mandatory set. */
  openDecision: string;
  proposedMandatory: string[];
  expertConfirmationRequired: string[];
}

export interface ProjectCargoDetails {
  description: string;
  lengthM: number | null;
  widthM: number | null;
  heightM: number | null;
  weightTons: number | null;
  liftingOrHandling: string | null;
  technicalConstraints: string | null;
  /** Commercial-only. Hidden from operations. */
  customerReference: string | null;
}

export interface CarrierRoute {
  status: "verified_contact" | "unavailable";
  organizationName: string | null;
  contactType: string | null;
  url: string | null;
  email: string | null;
  sourceUrl: string | null;
  verifiedAt: string | null;
  note: string;
}

export interface FreightEstimate {
  status: "available" | "unavailable";
  amount: number | null;
  currency: string | null;
  assumptions: string;
  timestamp: string | null;
  carrierConfirmationRequired: true;
  carrierRoute: CarrierRoute;
}

export interface PlannedPortCall {
  portId: string | null;
  name: string;
  role: "requested_load" | "requested_discharge" | "vessel_reported_origin" | "vessel_reported_destination";
  source: string;
}

export interface OptionSchedule {
  requestedDeparture: string | null;
  requestedArrival: string | null;
  reportedEta: string | null;
  source: string;
  updatedAt: string | null;
  freshness: Freshness;
  note: string;
}

export interface TransportOption {
  id: string;
  mode: TransportMode;
  found: boolean;
  vesselId: string | null;
  vesselName: string | null;
  vesselType: string | null;
  carrierName: string | null;
  direction: string;
  destination: string;
  routeSummary: string;
  plannedPortCalls: PlannedPortCall[];
  schedule: OptionSchedule;
  suitability: Fact;
  availability: Fact;
  carrierConfirmation: Fact;
  fitExplanation: string;
  uncertainty: string | null;
  freight: FreightEstimate;
  source: string;
  updatedAt: string | null;
  freshness: Freshness;
}

export interface RiskItem {
  id: string;
  ruleId: string;
  factor: "schedule" | "route" | "execution" | "weather" | "commercial";
  title: string;
  severity: RiskSeverity;
  evidence: string;
  humanReviewRequired: true;
  validationStatus: "proposed_pending_expert";
}

export interface ApprovalRecord {
  id: string;
  userId: string;
  userEmail: string;
  decision: "approve" | "reject";
  timestamp: string;
  reviewedVersion: number;
  note: string | null;
  /** What the human is allowing into a contractual decision. */
  covers: Array<"indicative_rate" | "risk_assessment" | "route_recommendation">;
}

export type ProjectCargoRequestStatus =
  | "DRAFT"
  | "COMPARED"
  | "APPROVED"
  | "REJECTED"
  | "AWARDED";

export interface ProjectCargoRequest {
  id: string;
  ownerUserId: string;
  version: number;
  status: ProjectCargoRequestStatus;
  originPortId: string;
  destinationPortId: string;
  originName: string;
  destinationName: string;
  requestedDeparture: string | null;
  requestedArrival: string | null;
  cargo: ProjectCargoDetails;
  fieldPolicy: FieldPolicy;
  matchingNote: string;
  options: TransportOption[];
  selectedOptionId: string | null;
  risks: RiskItem[];
  proposedRiskRules: ProposedRiskRule[];
  approvals: ApprovalRecord[];
  shipmentId: string | null;
  catalogue: CatalogueProvenance;
  createdAt: string;
  updatedAt: string;
}

export interface ProposedRiskRule {
  id: string;
  text: string;
  validationStatus: "proposed_pending_expert";
}

export interface CatalogueProvenance {
  kind: "sample_demonstration" | "live_snapshot";
  label: string;
  licensingNote: string;
  asOf: string | null;
}

export interface BaselinePlan {
  requestId: string;
  requestVersion: number;
  option: TransportOption;
  originName: string;
  destinationName: string;
  agreedAt: string;
}

export interface ChangeRecord {
  id: string;
  field: "eta" | "route" | "destination" | "port_calls" | "position";
  previousValue: string | null;
  newValue: string | null;
  baselineValue: string | null;
  timestamp: string;
  source: string;
  againstPlan: string | null;
}

export interface RiskChangeRecord {
  id: string;
  timestamp: string;
  source: string;
  summary: string;
  severity: RiskSeverity;
}

export interface MonitorSnapshot {
  position: { latitude: number; longitude: number } | null;
  positionTimestamp: string | null;
  positionSource: string | null;
  positionFreshness: Freshness;
  routeLabel: string | null;
  destination: string | null;
  nextPort: string | null;
  eta: string | null;
  portCalls: string[];
  updatedAt: string | null;
  source: string | null;
  freshness: Freshness;
  uncertain: boolean;
}

export interface ProjectCargoShipment {
  id: string;
  /** Demo identifier. Source-system id is an open decision. */
  identifierNote: string;
  requestId: string;
  ownerUserId: string;
  awardedByUserId: string;
  awardedAt: string;
  baseline: BaselinePlan;
  snapshot: MonitorSnapshot;
  changes: ChangeRecord[];
  riskChanges: RiskChangeRecord[];
  processedEventIds: string[];
}

export interface AlertSettings {
  provisional: true;
  label: string;
  etaThresholdHours: number;
  channel: "in_app";
  recipientUserIds: string[];
  recipientEmails: string[];
  escalationAfterHours: number;
  freshnessHours: number;
}

export interface ProjectCargoAlert {
  id: string;
  shipmentId: string;
  eventId: string;
  kind: "eta_change" | "port_arrival" | "weather";
  dedupKey: string;
  channel: "in_app";
  recipients: string[];
  summary: string;
  createdAt: string;
  thresholdHours: number | null;
  provisionalSettings: true;
  escalatesAfterHours: number;
  acknowledgedAt: string | null;
}

export interface MonitorEvent {
  eventId: string;
  /** Replay is never stored as live provider data. */
  source: "demo_replay" | "live_observation";
  observedAt: string;
  label: string;
  position?: { latitude: number; longitude: number } | null;
  eta?: string | null;
  destination?: string | null;
  routeLabel?: string | null;
  portCalls?: string[] | null;
  nextPort?: string | null;
  kind?: "update" | "port_arrival" | "weather";
  weatherSummary?: string | null;
}

export interface HistoryEntry {
  at: string;
  kind: "change" | "risk" | "alert" | "award";
  summary: string;
  source: string;
  previousValue?: string | null;
  newValue?: string | null;
  baselineValue?: string | null;
}
