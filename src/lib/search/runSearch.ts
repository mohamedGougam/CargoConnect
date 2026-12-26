import type { Vessel } from "@/domain/models";
import {
  createIdleSearchState,
  type LocationResolutionResult,
  type PortResolution,
  type RouteSearchState,
} from "@/domain/search/types";
import { logger } from "@/server/ops/logger";
import { getDefaultMaritimeIntentInterpreter } from "./intent/createInterpreter";
import {
  DeterministicInterpreter,
  intentToParsedQuery,
} from "./intent/deterministicInterpreter";
import type { MaritimeIntentInterpreter } from "./intent/MaritimeIntentInterpreter";
import { isOpenAiSearchEnabled } from "./intent/config";
import { getSearchPortIndex } from "./portIndex";
import {
  classifyLocationResolution,
  mergeResolutionOutcomes,
} from "./resolutionConfidence";
import { parseMaritimeQueryDeterministic } from "./parseQuery";
import { runNearbyVesselSearch } from "./nearbySearch";
import { resolveLocation } from "./resolvePorts";
import { resolvePlaceIntent } from "./resolvePlaceIntent";
import {
  amplifyPlaceAgainstCatalogue,
  placeNeedsCatalogueAmplify,
  type AmplifyPlaceResult,
} from "./catalogueAmplify";
import {
  ambiguousBothMessage,
  ambiguousNearMessage,
  catalogueNoMatchMessage,
  clarificationMessage,
  distinctPortsMessage,
  missingDestinationMessage,
  missingOriginMessage,
} from "./uxMessages";
import {
  activateRouteSearch,
  buildDestinationOptions,
  buildOriginOptions,
  pickNearestOriginDestinationPair,
} from "./activateSearch";
import type { MaritimePlaceIntent } from "@/domain/search/intent";
import { emptyPlaceIntent } from "./intent/schema";

export interface RunSearchInput {
  query: string;
  vessels: Vessel[];
  /** Injectable interpreter (tests / overrides). */
  interpreter?: MaritimeIntentInterpreter;
  /** Force skip OpenAI even when enabled (tests). */
  deterministicOnly?: boolean;
  /**
   * Injectable catalogue amplify (step 2). Tests pass a stub;
   * production uses OpenAI → verified catalogue hints.
   */
  amplifyPlace?: (input: {
    place: MaritimePlaceIntent;
    fallbackLabel?: string;
    ports: ReturnType<typeof getSearchPortIndex>;
  }) => Promise<AmplifyPlaceResult>;
}

/**
 * Mission search pipeline:
 * 1) User prompt (e.g. تونس إلى الصين)
 * 2) OpenAI understands source + destination geography
 * 3) Catalogue (+ OpenAI amplify) finds ports on each side
 * 4) Map the two closest ports by estimated maritime distance
 */
export async function runMaritimeRouteSearch(
  input: RunSearchInput,
): Promise<RouteSearchState> {
  const now = new Date().toISOString();
  const ports = getSearchPortIndex();
  const started = Date.now();

  const rawParsed = parseMaritimeQueryDeterministic(input.query);
  if (rawParsed.nearbyText) {
    return runNearbyVesselSearch({
      query: input.query,
      nearbyText: rawParsed.nearbyText,
      vessels: input.vessels,
      parsed: rawParsed,
      now,
    });
  }

  const deterministic = new DeterministicInterpreter();
  const detResult = await deterministic.interpret({ query: input.query });
  let parsed = intentToParsedQuery(
    detResult.intent,
    input.query,
    "deterministic",
  );

  let originRes = resolveLocation(parsed.originText, ports);
  let destRes = resolveLocation(parsed.destinationText, ports);
  let originOutcome = classifyLocationResolution(originRes);
  let destOutcome = classifyLocationResolution(destRes);
  let interpreterUsed: "deterministic" | "openai" = "deterministic";
  let interpretLatency = detResult.latencyMs;
  let fallbackUsed = false;
  let interpreterErrorCode: string | undefined;
  let originPlace: MaritimePlaceIntent = emptyPlaceIntent();
  let destPlace: MaritimePlaceIntent = emptyPlaceIntent();
  originPlace = {
    ...emptyPlaceIntent(),
    rawText: parsed.originText ?? null,
    interpretedName: parsed.originText ?? null,
  };
  destPlace = {
    ...emptyPlaceIntent(),
    rawText: parsed.destinationText ?? null,
    interpretedName: parsed.destinationText ?? null,
  };

  const deterministicStrong =
    Boolean(parsed.originText && parsed.destinationText) &&
    originOutcome === "auto" &&
    destOutcome === "auto" &&
    originRes.best &&
    destRes.best;

  const deterministicOneSided =
    Boolean(parsed.originText) !== Boolean(parsed.destinationText);

  const shouldTryOpenAi =
    !input.deterministicOnly &&
    !deterministicStrong &&
    !deterministicOneSided &&
    (Boolean(input.interpreter) || isOpenAiSearchEnabled());

  if (shouldTryOpenAi) {
    const interpreter =
      input.interpreter ?? getDefaultMaritimeIntentInterpreter();
    const aiResult = await interpreter.interpret({ query: input.query });
    interpretLatency = aiResult.latencyMs;
    fallbackUsed = Boolean(aiResult.fallbackUsed);
    if (aiResult.errorCode) interpreterErrorCode = aiResult.errorCode;

    if (aiResult.source === "openai" || !deterministicStrong) {
      const aiParsed = intentToParsedQuery(
        aiResult.intent,
        input.query,
        aiResult.source === "openai" ? "llm" : "deterministic",
      );
      // Prefer multi-field catalogue resolution from structured intent
      const aiOrigin =
        aiResult.source === "openai"
          ? resolvePlaceIntent(aiResult.intent.origin, ports)
          : resolveLocation(aiParsed.originText, ports);
      const aiDest =
        aiResult.source === "openai"
          ? resolvePlaceIntent(aiResult.intent.destination, ports)
          : resolveLocation(aiParsed.destinationText, ports);
      const aiOriginOutcome = classifyLocationResolution(aiOrigin);
      const aiDestOutcome = classifyLocationResolution(aiDest);

      const aiBetter =
        aiResult.source === "openai" &&
        (scoreOutcome(aiOriginOutcome, aiDestOutcome) >
          scoreOutcome(originOutcome, destOutcome) ||
          (!parsed.originText || !parsed.destinationText) ||
          originOutcome !== "auto" ||
          destOutcome !== "auto");

      if (aiBetter || aiResult.source === "openai") {
        parsed = aiParsed;
        originRes = aiOrigin;
        destRes = aiDest;
        originOutcome = aiOriginOutcome;
        destOutcome = aiDestOutcome;
        interpreterUsed = aiResult.source === "openai" ? "openai" : "deterministic";
        if (aiResult.source === "openai") {
          originPlace = aiResult.intent.origin;
          destPlace = aiResult.intent.destination;
        } else {
          originPlace = {
            ...emptyPlaceIntent(),
            rawText: parsed.originText ?? null,
            interpretedName: parsed.originText ?? null,
          };
          destPlace = {
            ...emptyPlaceIntent(),
            rawText: parsed.destinationText ?? null,
            interpretedName: parsed.destinationText ?? null,
          };
        }
      }
    }
  }

  // -------------------------------------------------------------------------
  // Step 3 — OpenAI searches ports on each side (catalogue amplify)
  // When deterministic lookup found no ports for an understood place, ask
  // OpenAI for ISO country + seaport names, then verify against the index.
  // -------------------------------------------------------------------------
  const canAmplify =
    !input.deterministicOnly &&
    (Boolean(input.amplifyPlace) ||
      Boolean(input.interpreter) ||
      isOpenAiSearchEnabled());
  const amplify = input.amplifyPlace ?? amplifyPlaceAgainstCatalogue;

  if (canAmplify && placeNeedsCatalogueAmplify(originRes) && parsed.originText) {
    const amp = await amplify({
      place: originPlace,
      fallbackLabel: parsed.originText,
      ports,
    });
    if (amp.used) {
      originRes = amp.result;
      originOutcome = classifyLocationResolution(originRes);
      interpreterUsed = "openai";
      interpretLatency += amp.latencyMs;
    } else if (amp.errorCode && !interpreterErrorCode) {
      interpreterErrorCode = amp.errorCode;
    }
  }

  if (
    canAmplify &&
    placeNeedsCatalogueAmplify(destRes) &&
    parsed.destinationText
  ) {
    const amp = await amplify({
      place: destPlace,
      fallbackLabel: parsed.destinationText,
      ports,
    });
    if (amp.used) {
      destRes = amp.result;
      destOutcome = classifyLocationResolution(destRes);
      interpreterUsed = "openai";
      interpretLatency += amp.latencyMs;
    } else if (amp.errorCode && !interpreterErrorCode) {
      interpreterErrorCode = amp.errorCode;
    }
  }

  const resolutionOutcome = mergeResolutionOutcomes(originOutcome, destOutcome);
  const language = parsed.detectedLanguage;

  logger.info("search.interpreter", {
    interpreter: interpreterUsed,
    language: language ?? null,
    resolution: resolutionOutcome,
    durationMs: Date.now() - started,
    interpretLatencyMs: interpretLatency,
    fallbackUsed,
    errorCode: interpreterErrorCode ?? null,
    success: resolutionOutcome === "auto",
  });

  const interpretMeta = {
    interpreterUsed,
    interpreterFallbackUsed: fallbackUsed,
    interpreterErrorCode,
  };

  if (!parsed.originText || !parsed.destinationText) {
    const ux =
      parsed.originText && !parsed.destinationText
        ? missingDestinationMessage(parsed.originText, language)
        : parsed.destinationText && !parsed.originText
          ? missingOriginMessage(parsed.destinationText, language)
          : clarificationMessage(
              "Could not identify both a source and destination. Try “Rotterdam to Alexandria” or “Barcelona to Algiers”.",
              language,
            );
    return {
      ...createIdleSearchState(),
      id: `search-${Date.now()}`,
      status: "error",
      originalQuery: input.query,
      parsed,
      ...interpretMeta,
      resolutionOutcome: "clarification",
      uxMessage: ux,
      errorMessage: ux,
      createdAt: now,
      updatedAt: now,
    };
  }

  // -------------------------------------------------------------------------
  // Step 4 — once ports are defined on both sides, map the 2 closest ports
  // -------------------------------------------------------------------------
  if (
    resolutionOutcome !== "auto" ||
    !originRes.best ||
    !destRes.best
  ) {
    const originPorts = portResolutionsForSide(originRes);
    const destPorts = portResolutionsForSide(destRes);

    if (
      originPorts.length > 0 &&
      destPorts.length > 0 &&
      (originPorts.length > 1 || destPorts.length > 1)
    ) {
      const pair = pickNearestOriginDestinationPair(originPorts, destPorts);
      if (pair) {
        const destinationOptions = buildDestinationOptions(
          pair.origin,
          destPorts,
          input.vessels,
        );
        const originOptions = buildOriginOptions(
          pair.destination,
          originPorts,
          input.vessels,
        );
        if (pair.origin.id === pair.destination.id) {
          const ux = distinctPortsMessage(language);
          return {
            ...createIdleSearchState(),
            id: `search-${Date.now()}`,
            status: "error",
            originalQuery: input.query,
            parsed,
            ...interpretMeta,
            resolutionOutcome: "clarification",
            uxMessage: ux,
            errorMessage: ux,
            createdAt: now,
            updatedAt: now,
          };
        }
        return activateRouteSearch({
          originalQuery: input.query,
          parsed,
          origin: pair.origin,
          destination: pair.destination,
          vessels: input.vessels,
          cargo: parsed.cargo,
          vesselType: parsed.vesselType,
          originCandidates: originPorts,
          destinationCandidates: destPorts,
          destinationOptions,
          originOptions,
          requestedDestinationLabel: destRes.queryText || parsed.destinationText,
          requestedOriginLabel: originRes.queryText || parsed.originText,
          destinationSelectionReason:
            destPorts.length > 1
              ? "shortest_maritime_distance"
              : originOutcome === "auto"
                ? "exact"
                : "shortest_maritime_distance",
          originSelectionReason:
            originPorts.length > 1
              ? "shortest_maritime_distance"
              : destOutcome === "auto"
                ? "exact"
                : "shortest_maritime_distance",
          ...interpretMeta,
          resolutionOutcome: "candidates",
          now,
        });
      }
    }

    const originMiss =
      Boolean(parsed.originText?.trim()) &&
      !originRes.best &&
      originRes.candidates.length === 0;
    const destMiss =
      Boolean(parsed.destinationText?.trim()) &&
      !destRes.best &&
      destRes.candidates.length === 0;

    if (originMiss || destMiss) {
      const missLabel = originMiss
        ? [
            parsed.originText,
            originRes.queryText !== parsed.originText
              ? originRes.queryText
              : null,
          ]
            .filter(Boolean)
            .join(", ")
        : [
            parsed.destinationText,
            destRes.queryText !== parsed.destinationText
              ? destRes.queryText
              : null,
          ]
            .filter(Boolean)
            .join(", ");
      const ux = catalogueNoMatchMessage(missLabel || "the requested place", language);
      return {
        ...createIdleSearchState(),
        id: `search-${Date.now()}`,
        status: "error",
        originalQuery: input.query,
        parsed,
        origin: originRes.best?.port,
        destination: destRes.best?.port,
        originCandidates: originRes.candidates,
        destinationCandidates: destRes.candidates,
        cargo: parsed.cargo,
        vesselType: parsed.vesselType,
        ...interpretMeta,
        resolutionOutcome: "catalogue_no_match",
        uxMessage: ux,
        errorMessage: ux,
        requestedDestinationLabel: parsed.destinationText,
        requestedOriginLabel: parsed.originText,
        createdAt: now,
        updatedAt: now,
      };
    }

    const ux =
      originOutcome === "auto" && destOutcome === "candidates" && destRes.queryText
        ? ambiguousNearMessage(destRes.queryText, language)
        : destOutcome === "auto" &&
            originOutcome === "candidates" &&
            originRes.queryText
          ? ambiguousNearMessage(originRes.queryText, language)
          : originOutcome === "candidates" && originRes.queryText
            ? ambiguousNearMessage(originRes.queryText, language)
            : destOutcome === "candidates" && destRes.queryText
              ? ambiguousNearMessage(destRes.queryText, language)
              : resolutionOutcome === "clarification"
                ? clarificationMessage(null, language)
                : ambiguousBothMessage(language);

    return {
      ...createIdleSearchState(),
      id: `search-${Date.now()}`,
      status: "ambiguous",
      originalQuery: input.query,
      parsed,
      origin: originRes.best?.port,
      destination: destRes.best?.port,
      originCandidates:
        originOutcome === "auto" ? undefined : originRes.candidates,
      destinationCandidates:
        destOutcome === "auto" ? undefined : destRes.candidates,
      cargo: parsed.cargo,
      vesselType: parsed.vesselType,
      ...interpretMeta,
      resolutionOutcome,
      uxMessage: ux,
      errorMessage: ux,
      requestedDestinationLabel:
        destOutcome === "candidates"
          ? destRes.queryText || parsed.destinationText
          : undefined,
      requestedOriginLabel:
        originOutcome === "candidates"
          ? originRes.queryText || parsed.originText
          : undefined,
      createdAt: now,
      updatedAt: now,
    };
  }

  const origin = originRes.best.port;
  const destination = destRes.best.port;

  if (origin.id === destination.id) {
    const ux = distinctPortsMessage(language);
    return {
      ...createIdleSearchState(),
      id: `search-${Date.now()}`,
      status: "error",
      originalQuery: input.query,
      parsed,
      origin,
      destination,
      ...interpretMeta,
      resolutionOutcome: "clarification",
      uxMessage: ux,
      errorMessage: ux,
      createdAt: now,
      updatedAt: now,
    };
  }

  return activateRouteSearch({
    originalQuery: input.query,
    parsed,
    origin,
    destination,
    vessels: input.vessels,
    cargo: parsed.cargo,
    vesselType: parsed.vesselType,
    originCandidates: originRes.candidates,
    destinationCandidates: destRes.candidates,
    destinationSelectionReason: "exact",
    originSelectionReason: "exact",
    requestedOriginLabel: parsed.originText,
    requestedDestinationLabel: parsed.destinationText,
    ...interpretMeta,
    resolutionOutcome: "auto",
    now,
  });
}

function scoreOutcome(
  origin: ReturnType<typeof classifyLocationResolution>,
  dest: ReturnType<typeof classifyLocationResolution>,
): number {
  const rank = (o: string) =>
    o === "auto" ? 3 : o === "candidates" ? 2 : 1;
  return rank(origin) + rank(dest);
}

/** Port set for one side of the mission (candidates, or the single best hit). */
function portResolutionsForSide(
  res: LocationResolutionResult,
): PortResolution[] {
  if (res.candidates.length > 0) return res.candidates;
  if (res.best) return [res.best];
  return [];
}
