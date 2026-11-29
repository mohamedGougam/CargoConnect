import { beforeEach, describe, expect, it } from "vitest";
import { buildTransportOptions } from "@/domain/projectCargo/matching";
import { loadPlanningCatalogue } from "@/server/projectCargo/catalogue";
import {
  approveProjectCargoRequest,
  awardProjectCargoShipment,
  compareProjectCargoRequest,
  exportShipmentHistory,
  getProjectCargoRequest,
  getProjectCargoShipment,
  replayProjectCargoEvent,
  saveProjectCargoRequest,
  selectProjectCargoOption,
  type Actor,
} from "@/server/projectCargo/service";
import { resetProjectCargoForTests } from "@/server/projectCargo/store";
import { ProjectCargoError } from "@/domain/projectCargo/policy";

const commercial: Actor = {
  userId: "user-commercial",
  email: "commercial.demo@cargoconnect.local",
  fullName: "Commercial Demo",
  role: "commercial",
};

const operations: Actor = {
  userId: "user-operations",
  email: "operations.demo@cargoconnect.local",
  fullName: "Operations Demo",
  role: "operations",
};

beforeEach(() => {
  resetProjectCargoForTests();
});

describe("project cargo journey", () => {
  it("saves a request with proposed fields and expert-confirmation flags", () => {
    const saved = saveProjectCargoRequest(commercial, {
      description: "Transformer",
      lengthM: 12,
      widthM: 4,
      heightM: 4,
      weightTons: 80,
      liftingOrHandling: "Shore crane at both ends",
      technicalConstraints: "Keep upright",
      customerReference: "ACME-14",
      originPortId: "port-rotterdam",
      destinationPortId: "port-alexandria",
      requestedDeparture: "2026-12-02T08:00:00.000Z",
    });

    expect(saved.cargo.weightTons).toBe(80);
    expect(saved.fieldPolicy.proposedMandatory).toEqual([
      "description",
      "weightTons",
      "originPortId",
      "destinationPortId",
    ]);
    expect(saved.fieldPolicy.expertConfirmationRequired).toContain("liftingOrHandling");
    expect(saved.fieldPolicy.openDecision).toMatch(/not confirmed/i);
  });

  it("rejects a save when a proposed mandatory field is missing", () => {
    expect(() =>
      saveProjectCargoRequest(commercial, {
        description: "Transformer",
        originPortId: "port-rotterdam",
        destinationPortId: "port-alexandria",
      }),
    ).toThrow(ProjectCargoError);
  });

  it("compares classes, keeps suitability distinct from availability, and leaves the rate unavailable", () => {
    const saved = saveProjectCargoRequest(commercial, baseCargo());
    const compared = compareProjectCargoRequest(commercial, saved.id);
    const heavy = compared.options.find((option) => option.mode === "heavy_lift");
    const bulk = compared.options.find((option) => option.mode === "bulk");

    expect(heavy?.vesselName).toBe("MED TRADER");
    expect(heavy?.suitability.state).toBe("uncertain");
    expect(heavy?.availability.state).toBe("unconfirmed");
    expect(heavy?.carrierConfirmation.state).toBe("unconfirmed");
    expect(heavy?.freight.status).toBe("unavailable");
    expect(heavy?.freight.currency).toBeNull();
    expect(heavy?.freight.timestamp).toBeNull();
    expect(heavy?.freight.carrierRoute.url).toMatch(/^https?:\/\//);
    expect(heavy?.source).toMatch(/Demonstration/);
    expect(heavy?.schedule.freshness).toBe("stale");
    expect(bulk?.suitability.state).toBe("not_supported");
    expect(compared.risks.some((risk) => risk.humanReviewRequired && risk.validationStatus === "proposed_pending_expert")).toBe(true);
    expect(compared.proposedRiskRules.length).toBeGreaterThan(0);
  });

  it("explains a no-match when nothing can carry the weight", () => {
    const saved = saveProjectCargoRequest(commercial, {
      ...baseCargo(),
      weightTons: 900000,
      liftingOrHandling: null,
    });
    const compared = compareProjectCargoRequest(commercial, saved.id);
    expect(compared.options.every((option) => option.suitability.state === "not_supported")).toBe(true);
    expect(compared.options.every((option) => option.fitExplanation.length > 20)).toBe(true);
  });

  it("explains an empty class instead of inventing a vessel", () => {
    const catalogue = loadPlanningCatalogue("2026-11-29T09:00:00.000Z");
    const options = buildTransportOptions({
      request: {
        originPortId: "port-rotterdam",
        destinationPortId: "port-alexandria",
        originName: "Rotterdam",
        destinationName: "Alexandria",
        requestedDeparture: null,
        requestedArrival: null,
        cargo: {
          description: "Crate",
          lengthM: null,
          widthM: null,
          heightM: null,
          weightTons: 10,
          liftingOrHandling: null,
          technicalConstraints: null,
          customerReference: null,
        },
      },
      vessels: [],
      ports: catalogue.ports,
      contacts: [],
      catalogue: catalogue.provenance,
      now: "2026-11-29T09:00:00.000Z",
      freshnessHours: 24,
    });
    expect(options.every((option) => option.vesselId === null)).toBe(true);
    expect(options[0]?.freight.carrierRoute.status).toBe("unavailable");
    expect(options[0]?.fitExplanation).toMatch(/No bulk vessel/i);
  });

  it("requires approval of the reviewed version before award and then monitors a labelled replay once", () => {
    const saved = saveProjectCargoRequest(commercial, baseCargo());
    const compared = compareProjectCargoRequest(commercial, saved.id);
    const heavy = compared.options.find((option) => option.mode === "heavy_lift");
    expect(heavy?.id).toBeTruthy();
    selectProjectCargoOption(commercial, saved.id, heavy!.id);
    expect(() => awardProjectCargoShipment(commercial, saved.id)).toThrow(/approve/i);

    const approved = approveProjectCargoRequest(
      commercial,
      saved.id,
      "approve",
      "Reviewed the unavailable rate, risks and route.",
    );
    expect(approved.approvals[0]?.userEmail).toBe(commercial.email);
    expect(approved.approvals[0]?.reviewedVersion).toBe(approved.version);
    expect(approved.approvals[0]?.covers).toContain("route_recommendation");

    const shipment = awardProjectCargoShipment(commercial, saved.id);
    expect(shipment.baseline.option.vesselId).toBe("vsl-med-trader");
    expect(shipment.baseline.option.routeSummary).toBeTruthy();
    expect(shipment.snapshot.position).toBeNull();
    expect(shipment.snapshot.positionFreshness).toBe("unavailable");

    const eta = "2026-12-20T12:00:00.000Z";
    const first = replayProjectCargoEvent(operations, shipment.id, {
      eventId: "replay-eta-1",
      source: "demo_replay",
      label: "Labelled demo replay — not a live provider event",
      observedAt: "2026-11-29T10:00:00.000Z",
      eta,
      position: { latitude: 36.1, longitude: 14.2 },
      kind: "update",
    }, "2026-11-29T10:00:00.000Z");
    expect(first.duplicate).toBe(false);
    expect(first.alerts.some((alert) => alert.kind === "eta_change")).toBe(true);
    expect(first.shipment.changes.some((change) => change.field === "eta" && change.newValue === eta)).toBe(true);
    expect(first.shipment.changes.find((change) => change.field === "eta")?.baselineValue).toBe(
      shipment.baseline.option.schedule.reportedEta,
    );
    expect(first.shipment.snapshot.positionFreshness).toBe("uncertain");
    expect(first.shipment.snapshot.source).toMatch(/demo_replay/);

    const second = replayProjectCargoEvent(operations, shipment.id, {
      eventId: "replay-eta-1",
      source: "demo_replay",
      label: "Labelled demo replay — not a live provider event",
      observedAt: "2026-11-29T10:05:00.000Z",
      eta,
      kind: "update",
    }, "2026-11-29T10:05:00.000Z");
    expect(second.duplicate).toBe(true);
    const viewed = getProjectCargoShipment(operations, shipment.id);
    expect(viewed.alerts.filter((alert) => alert.eventId === "replay-eta-1" && alert.kind === "eta_change")).toHaveLength(1);

    const exported = exportShipmentHistory(operations, shipment.id, "json");
    expect(exported.entries.map((entry) => entry.kind)).toContain("award");
    expect(exported.entries.map((entry) => entry.kind)).toContain("change");
    expect(exported.body).toMatch(/Retention is an open decision/);
  });

  it("hides cargo, customer and pricing from operations and blocks approval", () => {
    const saved = saveProjectCargoRequest(commercial, baseCargo());
    compareProjectCargoRequest(commercial, saved.id);
    const hidden = getProjectCargoRequest(operations, saved.id);
    expect(hidden.cargo.weightTons).toBeNull();
    expect(hidden.cargo.customerReference).toBeNull();
    expect(JSON.stringify(hidden)).not.toContain("ACME-14");
    expect(JSON.stringify(hidden)).not.toContain("80 t");
    expect(hidden.options[0]?.freight.assumptions).toMatch(/restricted/i);
    expect(hidden.options[0]?.freight.carrierRoute.email).toBeNull();

    expect(() =>
      approveProjectCargoRequest(operations, saved.id, "approve", null),
    ).toThrow(ProjectCargoError);
  });
});

function baseCargo() {
  return {
    description: "Transformer",
    lengthM: 12,
    widthM: 4,
    heightM: 4,
    weightTons: 80,
    liftingOrHandling: "Shore crane at both ends",
    customerReference: "ACME-14",
    originPortId: "port-rotterdam",
    destinationPortId: "port-alexandria",
  };
}
