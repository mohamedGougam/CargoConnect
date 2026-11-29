import { PROPOSED_RISK_RULES } from "./policy";
import type { ProjectCargoRequest, RiskItem } from "./types";

export function buildRiskAssessment(
  request: Pick<
    ProjectCargoRequest,
    "cargo" | "options" | "selectedOptionId" | "requestedDeparture"
  >,
): RiskItem[] {
  const selected =
    request.options.find((option) => option.id === request.selectedOptionId) ??
    request.options.find((option) => option.found) ??
    request.options[0];

  const risks: RiskItem[] = [];

  risks.push({
    id: "risk-schedule",
    ruleId: "R1",
    factor: "schedule",
    title: "Schedule is not carrier-confirmed",
    severity: selected?.schedule.reportedEta ? "MEDIUM" : "HIGH",
    evidence: selected
      ? selected.schedule.note
      : "No option has been compared yet, so no schedule evidence exists.",
    humanReviewRequired: true,
    validationStatus: "proposed_pending_expert",
  });

  risks.push({
    id: "risk-route",
    ruleId: "R2",
    factor: "route",
    title: "Route is not an agreed passage",
    severity: "MEDIUM",
    evidence:
      selected?.routeSummary ??
      "No selected route. Corridor or catalogue position is not a contractual route.",
    humanReviewRequired: true,
    validationStatus: "proposed_pending_expert",
  });

  if (request.cargo.liftingOrHandling?.trim()) {
    risks.push({
      id: "risk-lift",
      ruleId: "R3",
      factor: "execution",
      title: "Lifting need is not verified against gear",
      severity: "HIGH",
      evidence: `Requested handling: ${request.cargo.liftingOrHandling}. No crane or lift capacity is in the vessel feed.`,
      humanReviewRequired: true,
      validationStatus: "proposed_pending_expert",
    });
  }

  const weight = request.cargo.weightTons;
  const unsupported = request.options.filter(
    (option) => option.suitability.state === "not_supported",
  );
  if (weight != null) {
    risks.push({
      id: "risk-weight",
      ruleId: "R4",
      factor: "execution",
      title: "Weight check is incomplete or failed for part of the set",
      severity: unsupported.length === request.options.length ? "HIGH" : "MEDIUM",
      evidence:
        unsupported.length > 0
          ? unsupported.map((option) => option.suitability.evidence).join(" ")
          : `Requested weight ${weight} t. Capacity figures that exist were not exceeded, but deadweight is not treated as confirmed cargo capacity.`,
      humanReviewRequired: true,
      validationStatus: "proposed_pending_expert",
    });
  }

  risks.push({
    id: "risk-weather",
    ruleId: "R5",
    factor: "weather",
    title: "Weather disruption is not available from a live feed",
    severity: "INFO",
    evidence:
      "No weather provider is connected. A weather alert can only be demonstrated with a labelled replay, kept separate from live data.",
    humanReviewRequired: true,
    validationStatus: "proposed_pending_expert",
  });

  const freightMissing = request.options.every((option) => option.freight.status === "unavailable");
  if (freightMissing) {
    risks.push({
      id: "risk-rate",
      ruleId: "R6",
      factor: "commercial",
      title: "No indicative freight estimate is available",
      severity: "HIGH",
      evidence:
        "The rate is unavailable. Do not treat a missing figure as zero or as a quote. Carrier confirmation is required before any contractual use.",
      humanReviewRequired: true,
      validationStatus: "proposed_pending_expert",
    });
  }

  return risks;
}

export function proposedRules() {
  return PROPOSED_RISK_RULES;
}
