import type { Port, Vessel } from "@/domain/models";
import type { CommercialContact } from "@/domain/commercial/types";
import { MATCHING_NOTE } from "./policy";
import type {
  CarrierRoute,
  CatalogueProvenance,
  Fact,
  FreightEstimate,
  Freshness,
  OptionSchedule,
  PlannedPortCall,
  ProjectCargoRequest,
  TransportMode,
  TransportOption,
} from "./types";

const MODE_LABEL: Record<TransportMode, string> = {
  bulk: "Bulk",
  heavy_lift: "Heavy-lift",
  conventional: "Conventional",
};

export function modeForVessel(vessel: Vessel): TransportMode | null {
  if (vessel.type === "bulk_carrier") return "bulk";
  if (vessel.type === "multipurpose") return "heavy_lift";
  if (
    vessel.type === "general_cargo" ||
    vessel.type === "container" ||
    vessel.type === "ro_ro"
  ) {
    return "conventional";
  }
  return null;
}

export function buildTransportOptions(input: {
  request: Pick<
    ProjectCargoRequest,
    | "originPortId"
    | "destinationPortId"
    | "originName"
    | "destinationName"
    | "requestedDeparture"
    | "requestedArrival"
    | "cargo"
  >;
  vessels: Vessel[];
  ports: Port[];
  contacts: CommercialContact[];
  catalogue: CatalogueProvenance;
  now: string;
  freshnessHours: number;
}): TransportOption[] {
  const modes: TransportMode[] = ["bulk", "heavy_lift", "conventional"];
  return modes.map((mode) =>
    buildModeOption(mode, input),
  );
}

function buildModeOption(
  mode: TransportMode,
  input: {
    request: Pick<
      ProjectCargoRequest,
      | "originPortId"
      | "destinationPortId"
      | "originName"
      | "destinationName"
      | "requestedDeparture"
      | "requestedArrival"
      | "cargo"
    >;
    vessels: Vessel[];
    ports: Port[];
    contacts: CommercialContact[];
    catalogue: CatalogueProvenance;
    now: string;
    freshnessHours: number;
  },
): TransportOption {
  const candidates = input.vessels.filter((vessel) => modeForVessel(vessel) === mode);
  const ranked = candidates
    .map((vessel) => ({ vessel, lane: laneScore(vessel, input.request) }))
    .sort((a, b) => b.lane - a.lane || a.vessel.name.localeCompare(b.vessel.name));

  const freight = buildFreight(input.request, input.contacts, input.catalogue);
  const direction = `${input.request.originName} → ${input.request.destinationName}`;

  if (ranked.length === 0) {
    return emptyOption(mode, input, freight, direction);
  }

  const best = ranked[0];
  return optionFromVessel(mode, best.vessel, best.lane, input, freight, direction);
}

function emptyOption(
  mode: TransportMode,
  input: {
    request: Pick<
      ProjectCargoRequest,
      "originName" | "destinationName" | "requestedDeparture" | "requestedArrival" | "cargo"
    >;
    catalogue: CatalogueProvenance;
    now: string;
  },
  freight: FreightEstimate,
  direction: string,
): TransportOption {
  const why = `No ${MODE_LABEL[mode].toLowerCase()} vessel is in the current catalogue for this comparison. ${MATCHING_NOTE}`;
  return {
    id: `opt-${mode}-none`,
    mode,
    found: false,
    vesselId: null,
    vesselName: null,
    vesselType: null,
    carrierName: null,
    direction,
    destination: input.request.destinationName,
    routeSummary: "No route — no vessel of this class in the catalogue.",
    plannedPortCalls: requestedCalls(input.request),
    schedule: scheduleFor(null, input),
    suitability: {
      state: "not_supported",
      evidence: why,
    },
    availability: unconfirmedAvailability(),
    carrierConfirmation: unconfirmedCarrier(),
    fitExplanation: why,
    uncertainty: "Class coverage in the connected catalogue is incomplete.",
    freight,
    source: input.catalogue.label,
    updatedAt: input.catalogue.asOf,
    freshness: freshnessFor(input.catalogue.asOf, input.now, 24, input.catalogue.kind),
  };
}

function optionFromVessel(
  mode: TransportMode,
  vessel: Vessel,
  lane: number,
  input: {
    request: Pick<
      ProjectCargoRequest,
      | "originPortId"
      | "destinationPortId"
      | "originName"
      | "destinationName"
      | "requestedDeparture"
      | "requestedArrival"
      | "cargo"
    >;
    ports: Port[];
    catalogue: CatalogueProvenance;
    now: string;
    freshnessHours: number;
  },
  freight: FreightEstimate,
  direction: string,
): TransportOption {
  const suitability = assessSuitability(mode, vessel, input.request.cargo, lane);
  const portCalls = portCallsFor(vessel, input.request, input.ports);
  const onLane = lane >= 3;
  const uncertaintyParts: string[] = [];
  if (!onLane) {
    uncertaintyParts.push(
      "This vessel is not reported on the requested origin and destination pair.",
    );
  }
  if (suitability.state !== "supported") {
    uncertaintyParts.push(suitability.evidence);
  }
  if (input.request.cargo.liftingOrHandling && mode === "heavy_lift") {
    uncertaintyParts.push(
      "No crane or heavy-lift gear figure is present in the vessel feed.",
    );
  }

  const reportedDest = portName(input.ports, vessel.destinationPortId) ?? vessel.destinationRaw ?? "unavailable";

  return {
    id: `opt-${mode}-${vessel.id}`,
    mode,
    found: suitability.state !== "not_supported",
    vesselId: vessel.id,
    vesselName: vessel.name,
    vesselType: vessel.type,
    carrierName: null,
    direction,
    destination: input.request.destinationName,
    routeSummary: onLane
      ? `${vessel.name} is reported from ${portName(input.ports, vessel.originPortId) ?? "an unknown origin"} toward ${reportedDest}. Intermediate calls are not in the feed.`
      : `${vessel.name} is a ${MODE_LABEL[mode].toLowerCase()} candidate elsewhere in the catalogue (reported destination ${reportedDest}). It is not a confirmed sailing on ${direction}.`,
    plannedPortCalls: portCalls,
    schedule: scheduleFor(vessel, input),
    suitability,
    availability: unconfirmedAvailability(vessel),
    carrierConfirmation: unconfirmedCarrier(),
    fitExplanation: suitability.evidence,
    uncertainty: uncertaintyParts.length ? uncertaintyParts.join(" ") : null,
    freight,
    source: input.catalogue.label,
    updatedAt: vessel.meta?.sourceTimestamp ?? input.catalogue.asOf,
    freshness: freshnessFor(
      vessel.meta?.sourceTimestamp ?? input.catalogue.asOf,
      input.now,
      input.freshnessHours,
      input.catalogue.kind,
    ),
  };
}

function assessSuitability(
  mode: TransportMode,
  vessel: Vessel,
  cargo: ProjectCargoRequest["cargo"],
  lane: number,
): Fact {
  const lifting = Boolean(cargo.liftingOrHandling?.trim());
  if (lifting && mode !== "heavy_lift") {
    return {
      state: "not_supported",
      evidence: `Proposed rule: ${vessel.name} is classed as ${MODE_LABEL[mode].toLowerCase()}, which is not treated as suitable when lifting or crane handling is requested. Pending expert confirmation. Weight and position were not used to override that rule.`,
    };
  }

  const capacity = vessel.cargo?.capacityTons ?? null;
  const dwt = vessel.specifications?.deadweightTons ?? null;
  const weight = cargo.weightTons;

  if (weight != null && capacity != null && weight > capacity) {
    return {
      state: "not_supported",
      evidence: `${vessel.name} lists cargo capacity ${capacity} t, below the requested ${weight} t.`,
    };
  }
  if (weight != null && capacity == null && dwt != null && weight > dwt) {
    return {
      state: "not_supported",
      evidence: `${vessel.name} lists deadweight ${dwt} t, below the requested ${weight} t. Deadweight is not a confirmed cargo capacity.`,
    };
  }

  if (mode === "heavy_lift") {
    return {
      state: "uncertain",
      evidence: `${vessel.name} is a multipurpose vessel and is only a heavy-lift candidate under the proposed rule. ${
        lifting
          ? `Lifting need “${cargo.liftingOrHandling}” cannot be checked because gear data is absent.`
          : "No lifting need was entered, and gear data is still absent."
      } ${lane >= 3 ? "The reported voyage matches the requested ports." : "The reported voyage does not match both requested ports."} ${
        weight != null && capacity != null
          ? `Requested weight ${weight} t is within listed capacity ${capacity} t.`
          : "A verified capacity comparison is incomplete."
      }`,
    };
  }

  if (weight != null && capacity == null) {
    return {
      state: "uncertain",
      evidence: `${vessel.name} matches the proposed ${MODE_LABEL[mode].toLowerCase()} class, but cargo capacity is not in the feed${
        dwt != null ? ` (deadweight ${dwt} t is only a hull figure)` : ""
      }. Suitability for ${weight} t is not confirmed.`,
    };
  }

  if (lane < 3) {
    return {
      state: "uncertain",
      evidence: `${vessel.name} matches the proposed ${MODE_LABEL[mode].toLowerCase()} class${
        weight != null && capacity != null ? ` and listed capacity covers ${weight} t` : ""
      }, but it is not reported on the requested port pair.`,
    };
  }

  return {
    state: "supported",
    evidence: `${vessel.name} matches the proposed ${MODE_LABEL[mode].toLowerCase()} class, is reported on the requested port pair${
      weight != null && capacity != null ? `, and listed capacity covers ${weight} t` : ""
    }. This is not a fixture.`,
  };
}

function unconfirmedAvailability(vessel?: Vessel): Fact {
  const nav = vessel
    ? ` Latest nav status in the feed is “${vessel.status}”${
        vessel.speed != null ? ` at ${vessel.speed} kn` : ""
      }.`
    : "";
  return {
    state: "unconfirmed",
    evidence: `Commercial availability is a separate fact from vessel class and from position.${nav} No open stem, fixture or carrier acceptance is in the data.`,
  };
}

function unconfirmedCarrier(): Fact {
  return {
    state: "unconfirmed",
    evidence:
      "No carrier has confirmed this option. A directory contact, when shown, is only a route to ask. It is not an acceptance.",
  };
}

function buildFreight(
  request: { originPortId: string; destinationPortId: string },
  contacts: CommercialContact[],
  catalogue: CatalogueProvenance,
): FreightEstimate {
  return {
    status: "unavailable",
    amount: null,
    currency: null,
    assumptions: `No licensed freight-rate source is connected (${catalogue.kind}). An indicative amount is not shown. Any later rate needs a validity period that has not been agreed, and it needs carrier confirmation before it can be used in an offer.`,
    timestamp: null,
    carrierConfirmationRequired: true,
    carrierRoute: carrierRouteFor(request, contacts),
  };
}

const CONTACT_RANK: Record<string, number> = {
  CARRIER: 0,
  SHIPPING_AGENT: 1,
  BROKER: 2,
  PORT_COMMERCIAL: 3,
  OTHER: 4,
};

function carrierRouteFor(
  request: { originPortId: string; destinationPortId: string },
  contacts: CommercialContact[],
): CarrierRoute {
  const related = contacts
    .filter(
      (contact) =>
        contact.portId === request.originPortId ||
        contact.portId === request.destinationPortId,
    )
    .sort(
      (a, b) =>
        (CONTACT_RANK[a.contactType] ?? 9) - (CONTACT_RANK[b.contactType] ?? 9),
    );
  const contact = related.find((item) => item.website || item.email) ?? null;
  if (!contact) {
    return {
      status: "unavailable",
      organizationName: null,
      contactType: null,
      url: null,
      email: null,
      sourceUrl: null,
      verifiedAt: null,
      note: "No verified carrier page or contact is on file for the requested ports.",
    };
  }
  return {
    status: "verified_contact",
    organizationName: contact.organizationName,
    contactType: contact.contactType,
    url: contact.website ?? null,
    email: contact.email ?? null,
    sourceUrl: contact.sourceUrl,
    verifiedAt: contact.verifiedAt,
    note: "Verified directory contact only. This organisation has not confirmed the cargo, the rate or the vessel.",
  };
}

function scheduleFor(
  vessel: Vessel | null,
  input: {
    request: { requestedDeparture: string | null; requestedArrival: string | null };
    now: string;
    catalogue: CatalogueProvenance;
  },
): OptionSchedule {
  const eta = vessel?.eta ?? null;
  let freshness: Freshness = "unavailable";
  if (eta) {
    freshness = Date.parse(eta) < Date.parse(input.now) ? "stale" : "uncertain";
  }
  return {
    requestedDeparture: input.request.requestedDeparture,
    requestedArrival: input.request.requestedArrival,
    reportedEta: eta,
    source: eta
      ? `${input.catalogue.label} — reported ETA field, not a carrier schedule`
      : "unavailable",
    updatedAt: eta ? input.catalogue.asOf : null,
    freshness,
    note: eta
      ? "Carrier confirmation is still required. This ETA is not a booking schedule."
      : "No schedule is available for this option.",
  };
}

function portCallsFor(
  vessel: Vessel,
  request: { originPortId: string; destinationPortId: string; originName: string; destinationName: string },
  ports: Port[],
): PlannedPortCall[] {
  const calls: PlannedPortCall[] = [
    {
      portId: request.originPortId,
      name: request.originName,
      role: "requested_load",
      source: "transport request",
    },
    {
      portId: request.destinationPortId,
      name: request.destinationName,
      role: "requested_discharge",
      source: "transport request",
    },
  ];
  if (vessel.originPortId && vessel.originPortId !== request.originPortId) {
    calls.push({
      portId: vessel.originPortId,
      name: portName(ports, vessel.originPortId) ?? vessel.originPortId,
      role: "vessel_reported_origin",
      source: "vessel record",
    });
  }
  if (vessel.destinationPortId && vessel.destinationPortId !== request.destinationPortId) {
    calls.push({
      portId: vessel.destinationPortId,
      name: portName(ports, vessel.destinationPortId) ?? vessel.destinationPortId,
      role: "vessel_reported_destination",
      source: "vessel record",
    });
  }
  return calls;
}

function requestedCalls(request: {
  originName: string;
  destinationName: string;
}): PlannedPortCall[] {
  return [
    {
      portId: null,
      name: request.originName,
      role: "requested_load",
      source: "transport request",
    },
    {
      portId: null,
      name: request.destinationName,
      role: "requested_discharge",
      source: "transport request",
    },
  ];
}

function laneScore(
  vessel: Vessel,
  request: { originPortId: string; destinationPortId: string },
): number {
  const origin = vessel.originPortId === request.originPortId;
  const destination = vessel.destinationPortId === request.destinationPortId;
  if (origin && destination) return 3;
  if (destination) return 2;
  if (origin) return 1;
  return 0;
}

function portName(ports: Port[], id: string | undefined): string | null {
  if (!id) return null;
  return ports.find((port) => port.id === id)?.name ?? null;
}

export function freshnessFor(
  updatedAt: string | null,
  now: string,
  freshnessHours: number,
  kind: CatalogueProvenance["kind"] | string,
): Freshness {
  if (!updatedAt) {
    return kind === "sample_demonstration" || kind === "demo_replay" ? "uncertain" : "unavailable";
  }
  const age = Date.parse(now) - Date.parse(updatedAt);
  if (!Number.isFinite(age)) return "uncertain";
  if (age > freshnessHours * 60 * 60 * 1000) return "stale";
  if (kind === "sample_demonstration" || kind === "demo_replay") return "uncertain";
  return "fresh";
}
