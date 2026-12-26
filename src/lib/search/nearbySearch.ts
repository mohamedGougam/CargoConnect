import type { Port, Vessel } from "@/domain/models";
import type { RelevantVesselHit, RouteSearchState } from "@/domain/search/types";
import { createIdleSearchState } from "@/domain/search/types";
import { haversineKm } from "@/lib/search/buildCorridor";
import { countVesselTypes } from "@/lib/search/scoreVessels";
import { getSearchPortIndex } from "@/lib/search/portIndex";
import { resolveLocation } from "@/lib/search/resolvePorts";
import { catalogueNoMatchMessage } from "@/lib/search/uxMessages";

const NEARBY_RADIUS_KM = 150;

export function matchNearbyVessels(
  vessels: Vessel[],
  port: Port,
): RelevantVesselHit[] {
  const hits: RelevantVesselHit[] = [];
  const portName = port.name.toLowerCase();
  const nameHint = portName.slice(0, Math.min(6, portName.length));

  for (const vessel of vessels) {
    const reasons: string[] = [];
    const distanceKm = haversineKm(vessel.position, port.position);
    if (distanceKm <= NEARBY_RADIUS_KM) reasons.push("near_port");
    if (vessel.originPortId === port.id) reasons.push("origin_port");
    if (vessel.destinationPortId === port.id) reasons.push("destination_port");
    const destRaw = vessel.destinationRaw?.toLowerCase() ?? "";
    if (nameHint.length >= 4 && destRaw.includes(nameHint)) {
      reasons.push("ais_destination_text");
    }
    if (!reasons.length) continue;
    const score = Math.max(
      20,
      Math.round(100 - Math.min(distanceKm, NEARBY_RADIUS_KM) * 0.4),
    );
    hits.push({
      vesselId: vessel.id,
      mmsi: vessel.mmsi,
      score,
      reasons,
    });
  }

  return hits.sort((a, b) => b.score - a.score);
}

export function activateNearbySearch(params: {
  originalQuery: string;
  parsed?: RouteSearchState["parsed"];
  port: Port;
  vessels: Vessel[];
  now?: string;
}): RouteSearchState {
  const now = params.now ?? new Date().toISOString();
  const hits = matchNearbyVessels(params.vessels, params.port);
  const relevantVesselIds = hits.map((hit) => hit.vesselId);
  return {
    ...createIdleSearchState(),
    id: `search-nearby-${Date.now()}`,
    status: "nearby",
    originalQuery: params.originalQuery,
    parsed: params.parsed,
    origin: params.port,
    relevantVesselIds,
    relevantHits: hits,
    vesselTypeCounts: countVesselTypes(params.vessels, relevantVesselIds),
    resolutionOutcome: "auto",
    createdAt: now,
    updatedAt: now,
  };
}

export function runNearbyVesselSearch(params: {
  query: string;
  nearbyText: string;
  vessels: Vessel[];
  parsed?: RouteSearchState["parsed"];
  now?: string;
}): RouteSearchState {
  const now = params.now ?? new Date().toISOString();
  const ports = getSearchPortIndex();
  const resolution = resolveLocation(params.nearbyText, ports);
  const language = params.parsed?.detectedLanguage;

  if (!resolution.best && resolution.candidates.length === 0) {
    const ux = catalogueNoMatchMessage(params.nearbyText, language);
    return {
      ...createIdleSearchState(),
      id: `search-${Date.now()}`,
      status: "error",
      originalQuery: params.query,
      parsed: params.parsed,
      resolutionOutcome: "catalogue_no_match",
      uxMessage: ux,
      errorMessage: ux,
      createdAt: now,
      updatedAt: now,
    };
  }

  if (resolution.ambiguous && resolution.candidates.length > 1 && !resolution.best) {
    return {
      ...createIdleSearchState(),
      id: `search-${Date.now()}`,
      status: "ambiguous",
      originalQuery: params.query,
      parsed: params.parsed,
      originCandidates: resolution.candidates,
      resolutionOutcome: "candidates",
      uxMessage: `I found a few possible ports near “${params.nearbyText}”.`,
      errorMessage: `I found a few possible ports near “${params.nearbyText}”.`,
      createdAt: now,
      updatedAt: now,
    };
  }

  const port = resolution.best?.port ?? resolution.candidates[0]?.port;
  if (!port) {
    const ux = catalogueNoMatchMessage(params.nearbyText, language);
    return {
      ...createIdleSearchState(),
      id: `search-${Date.now()}`,
      status: "error",
      originalQuery: params.query,
      parsed: params.parsed,
      resolutionOutcome: "catalogue_no_match",
      uxMessage: ux,
      errorMessage: ux,
      createdAt: now,
      updatedAt: now,
    };
  }

  return activateNearbySearch({
    originalQuery: params.query,
    parsed: params.parsed,
    port,
    vessels: params.vessels,
    now,
  });
}
