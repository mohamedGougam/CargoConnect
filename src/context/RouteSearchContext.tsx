"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Vessel } from "@/domain/models";
import {
  createIdleSearchState,
  isCompleteRouteSearch,
  type RouteSearchState,
} from "@/domain/search/types";
import {
  applyDestinationTextBoost,
  countVesselTypes,
  scoreRelevantVessels,
} from "@/lib/search/scoreVessels";
import { switchSearchDestination, switchSearchRoute } from "@/lib/search/activateSearch";
import { countAisDestinationVessels } from "@/lib/search/aisDestinationMatch";
import { matchNearbyVessels } from "@/lib/search/nearbySearch";

interface RouteSearchContextValue {
  search: RouteSearchState;
  isSearching: boolean;
  runQuery: (query: string, vessels: Vessel[]) => Promise<RouteSearchState | null>;
  clearSearch: () => void;
  /** Switch destination among ranked options without a new OpenAI call. */
  selectDestination: (portId: string, vessels: Vessel[]) => void;
  /** Switch origin→destination pair among alternative routes without re-search. */
  selectRoute: (
    originPortId: string,
    destinationPortId: string,
    vessels: Vessel[],
  ) => void;
  /** Recompute relevance when live vessel snapshot changes. */
  refreshRelevance: (vessels: Vessel[]) => void;
  relevantIdSet: Set<string>;
}

const RouteSearchContext = createContext<RouteSearchContextValue | null>(null);

function stripRouteSearchParams() {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  url.searchParams.delete("q");
  url.searchParams.delete("from");
  url.searchParams.delete("to");
  window.history.replaceState({}, "", url.pathname + url.search);
}

export function RouteSearchProvider({ children }: { children: ReactNode }) {
  const [search, setSearch] = useState<RouteSearchState>(createIdleSearchState);
  const [isSearching, setIsSearching] = useState(false);
  const searchGenerationRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  const clearSearch = useCallback(() => {
    searchGenerationRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    setIsSearching(false);
    setSearch(createIdleSearchState());
    stripRouteSearchParams();
  }, []);

  const applyUrl = useCallback((state: RouteSearchState) => {
    if (typeof window === "undefined") return;
    if (!isCompleteRouteSearch(state) || !state.originalQuery) {
      stripRouteSearchParams();
      return;
    }
    const url = new URL(window.location.href);
    url.searchParams.set("q", state.originalQuery);
    if (state.origin?.id) url.searchParams.set("from", state.origin.id);
    if (state.destination?.id) url.searchParams.set("to", state.destination.id);
    window.history.replaceState({}, "", url.pathname + url.search);
  }, []);

  const runQuery = useCallback(
    async (query: string, vessels: Vessel[]) => {
      const generation = ++searchGenerationRef.current;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setIsSearching(true);
      setSearch({
        ...createIdleSearchState(),
        status: "loading",
        originalQuery: query,
        updatedAt: new Date().toISOString(),
      });
      try {
        const res = await fetch("/api/maritime/search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            query,
            vessels: vessels.map(compactVessel),
          }),
        });
        if (generation !== searchGenerationRef.current) return null;
        if (!res.ok) {
          throw new Error(`Search failed (${res.status})`);
        }
        const data = (await res.json()) as { search: RouteSearchState };
        if (generation !== searchGenerationRef.current) return null;
        setSearch(data.search);
        applyUrl(data.search);
        return data.search;
      } catch (err) {
        if (generation !== searchGenerationRef.current) return null;
        if (err instanceof DOMException && err.name === "AbortError") return null;
        if (err instanceof Error && err.name === "AbortError") return null;
        const failed: RouteSearchState = {
          ...createIdleSearchState(),
          id: `search-err-${Date.now()}`,
          status: "error",
          originalQuery: query,
          errorMessage:
            err instanceof Error ? err.message : "Search request failed",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        setSearch(failed);
        stripRouteSearchParams();
        return failed;
      } finally {
        if (generation === searchGenerationRef.current) {
          setIsSearching(false);
        }
      }
      return null;
    },
    [applyUrl],
  );

  const selectDestination = useCallback(
    (portId: string, vessels: Vessel[]) => {
      setSearch((prev) => {
        if (prev.status !== "active" || !prev.origin) return prev;
        const next = switchSearchDestination(prev, portId, vessels);
        applyUrl(next);
        return next;
      });
    },
    [applyUrl],
  );

  const selectRoute = useCallback(
    (originPortId: string, destinationPortId: string, vessels: Vessel[]) => {
      setSearch((prev) => {
        if (prev.status !== "active") return prev;
        const next = switchSearchRoute(
          prev,
          originPortId,
          destinationPortId,
          vessels,
        );
        applyUrl(next);
        return next;
      });
    },
    [applyUrl],
  );

  const refreshRelevance = useCallback((vessels: Vessel[]) => {
    setSearch((prev) => {
      if (prev.status === "nearby" && prev.origin) {
        const hits = matchNearbyVessels(vessels, prev.origin);
        const relevantVesselIds = hits.map((h) => h.vesselId);
        const sameIds =
          prev.relevantVesselIds.length === relevantVesselIds.length &&
          prev.relevantVesselIds.every((id, i) => id === relevantVesselIds[i]);
        if (sameIds) return prev;
        return {
          ...prev,
          relevantHits: hits,
          relevantVesselIds,
          vesselTypeCounts: countVesselTypes(vessels, relevantVesselIds),
          updatedAt: new Date().toISOString(),
        };
      }

      if (prev.status !== "active" || !prev.corridor || !prev.origin || !prev.destination) {
        return prev;
      }
      let hits = scoreRelevantVessels(vessels, {
        corridor: prev.corridor,
        originLatLon: prev.origin.position,
        destinationLatLon: prev.destination.position,
        vesselType: prev.vesselType,
        cargo: prev.cargo,
      });
      hits = applyDestinationTextBoost(
        vessels,
        hits,
        prev.destination.name,
        prev.origin.name,
      );
      const relevantVesselIds = hits.map((h) => h.vesselId);

      let destinationOptions = prev.destinationOptions;
      if (destinationOptions?.length) {
        destinationOptions = destinationOptions.map((o) => ({
          ...o,
          aisDestinationVesselCount: countAisDestinationVessels(vessels, o.port),
        }));
      }

      const sameIds =
        prev.relevantVesselIds.length === relevantVesselIds.length &&
        prev.relevantVesselIds.every((id, i) => id === relevantVesselIds[i]);
      const sameAis =
        !destinationOptions ||
        (prev.destinationOptions?.every(
          (o, i) =>
            o.aisDestinationVesselCount ===
            destinationOptions![i]?.aisDestinationVesselCount,
        ) ??
          true);
      if (sameIds && sameAis) return prev;
      return {
        ...prev,
        relevantHits: hits,
        relevantVesselIds,
        vesselTypeCounts: countVesselTypes(vessels, relevantVesselIds),
        destinationOptions,
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const relevantIdSet = useMemo(
    () => new Set(search.relevantVesselIds),
    [search.relevantVesselIds],
  );

  const value = useMemo(
    () => ({
      search,
      isSearching,
      runQuery,
      clearSearch,
      selectDestination,
      selectRoute,
      refreshRelevance,
      relevantIdSet,
    }),
    [
      search,
      isSearching,
      runQuery,
      clearSearch,
      selectDestination,
      selectRoute,
      refreshRelevance,
      relevantIdSet,
    ],
  );

  return (
    <RouteSearchContext.Provider value={value}>{children}</RouteSearchContext.Provider>
  );
}

export function useRouteSearch(): RouteSearchContextValue {
  const ctx = useContext(RouteSearchContext);
  if (!ctx) {
    throw new Error("useRouteSearch must be used within RouteSearchProvider");
  }
  return ctx;
}

function compactVessel(v: Vessel): Vessel {
  return {
    id: v.id,
    name: v.name,
    mmsi: v.mmsi,
    type: v.type,
    cargoCategory: v.cargoCategory,
    position: v.position,
    course: v.course,
    heading: v.heading,
    speed: v.speed,
    status: v.status,
    originPortId: v.originPortId,
    destinationPortId: v.destinationPortId,
    destinationRaw: v.destinationRaw,
    meta: v.meta,
  };
}
