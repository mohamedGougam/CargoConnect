"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { MaritimeRoute, Port, Vessel } from "@/domain/models";
import { createMaritimeDataProvider } from "@/data/providers";
import type { MaritimeViewportQuery } from "@/data/providers/types";
import { getClientMaritimeMode } from "@/lib/config/maritimeMode";
import {
  LIVE_VESSEL_UNAVAILABLE_MESSAGE,
  type AisFeedStatus,
} from "@/lib/maritime/aisFeed";

export interface MapViewportState {
  west: number;
  south: number;
  east: number;
  north: number;
  zoom: number;
}

export interface MaritimeDataset {
  vessels: Vessel[];
  ports: Port[];
  routes: MaritimeRoute[];
  isDemonstrationData: boolean;
  statusLabel: string;
  feed: AisFeedStatus;
  feedReady: boolean;
  isLoading: boolean;
  error: string | null;
  /** Fresh AIS positions in the server cache, including outside the current view. */
  freshCount: number;
  /** True after a successful load that used the current map viewport. */
  viewportApplied: boolean;
  /** Report map camera so live modes fetch viewport AIS. */
  setMapViewport: (viewport: MapViewportState) => void;
  /** Load fresh AIS positions without a viewport filter. */
  loadFreshVessels: () => Promise<Vessel[]>;
}

const DEFAULT_POLL_MS = 10_000;
const VIEWPORT_DEBOUNCE_MS = 400;

const UNAVAILABLE_FEED: AisFeedStatus = {
  source: "none",
  availability: "unavailable",
  lastUpdate: null,
};

async function resolveProvider() {
  const mode = getClientMaritimeMode();
  if (mode === "sample") {
    return createMaritimeDataProvider("sample");
  }
  return mode === "live"
    ? createMaritimeDataProvider("live")
    : createMaritimeDataProvider("composite");
}

/**
 * Load maritime data via MaritimeDataProvider.
 * Live/composite modes poll viewport snapshots — never subscribe to AIS in the browser.
 */
export function useMaritimeData(): MaritimeDataset {
  const [vessels, setVessels] = useState<Vessel[]>([]);
  const [ports, setPorts] = useState<Port[]>([]);
  const [routes, setRoutes] = useState<MaritimeRoute[]>([]);
  const [isDemonstrationData, setIsDemonstrationData] = useState(false);
  const [statusLabel, setStatusLabel] = useState("");
  const [feed, setFeed] = useState<AisFeedStatus>(UNAVAILABLE_FEED);
  const [feedReady, setFeedReady] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [freshCount, setFreshCount] = useState(0);
  const [viewportApplied, setViewportApplied] = useState(false);

  const viewportRef = useRef<MaritimeViewportQuery | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loadGen = useRef(0);

  const load = useCallback(async (isInitial: boolean) => {
    const gen = ++loadGen.current;
    if (isInitial) {
      setIsLoading(true);
      setError(null);
    }
    try {
      const provider = await resolveProvider();
      const vp = viewportRef.current ?? undefined;
      const [nextVessels, nextPorts, nextRoutes] = await Promise.all([
        provider.getVessels(vp),
        provider.getPorts(vp),
        provider.getRoutes(),
      ]);
      if (gen !== loadGen.current) return;
      const demonstration = provider.isDemonstrationData;
      const nextFeed = provider.readFeedStatus?.() ?? UNAVAILABLE_FEED;
      const visibleVessels = demonstration
        ? nextVessels
        : nextVessels.filter((vessel) => vessel.meta?.source === "AISSTREAM");
      setVessels(visibleVessels);
      setPorts(nextPorts);
      setRoutes(demonstration ? nextRoutes : []);
      setIsDemonstrationData(demonstration);
      setFeed(nextFeed);
      setFreshCount(demonstration ? 0 : (provider.readFreshCount?.() ?? 0));
      setViewportApplied(Boolean(vp));
      setStatusLabel(
        demonstration
          ? provider.statusLabel
          : nextFeed.availability === "unavailable"
            ? LIVE_VESSEL_UNAVAILABLE_MESSAGE
            : provider.statusLabel,
      );
      setFeedReady(true);
      setError(null);
    } catch (err) {
      if (gen !== loadGen.current) return;
      setVessels([]);
      setRoutes([]);
      setIsDemonstrationData(false);
      setFeed(UNAVAILABLE_FEED);
      setFreshCount(0);
      setViewportApplied(false);
      setStatusLabel(LIVE_VESSEL_UNAVAILABLE_MESSAGE);
      setFeedReady(true);
      setError(null);
      void err;
    } finally {
      if (gen === loadGen.current && isInitial) setIsLoading(false);
    }
  }, []);

  const loadFreshVessels = useCallback(async () => {
    const provider = await resolveProvider();
    if (provider.isDemonstrationData) return [];
    const next = await provider.getVessels();
    setFreshCount(provider.readFreshCount?.() ?? next.length);
    return next.filter(
      (vessel) =>
        vessel.meta?.source === "AISSTREAM" && vessel.meta.freshness === "live",
    );
  }, []);

  const setMapViewport = useCallback(
    (viewport: MapViewportState) => {
      viewportRef.current = {
        minLon: viewport.west,
        minLat: viewport.south,
        maxLon: viewport.east,
        maxLat: viewport.north,
        zoom: viewport.zoom,
      };
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        debounceRef.current = null;
        void load(false);
      }, VIEWPORT_DEBOUNCE_MS);
    },
    [load],
  );

  useEffect(() => {
    let cancelled = false;
    const pollMs =
      Number(process.env.NEXT_PUBLIC_MARITIME_POLL_INTERVAL_MS) || DEFAULT_POLL_MS;

    const runInitial = () => {
      void load(true);
    };
    // Defer initial load out of the effect body to avoid sync setState lint.
    const t = window.setTimeout(runInitial, 0);

    if (pollMs > 0) {
      const id = window.setInterval(() => {
        if (!cancelled) void load(false);
      }, pollMs);
      return () => {
        cancelled = true;
        window.clearTimeout(t);
        window.clearInterval(id);
        if (debounceRef.current) clearTimeout(debounceRef.current);
      };
    }

    return () => {
      cancelled = true;
      window.clearTimeout(t);
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [load]);

  return {
    vessels,
    ports,
    routes,
    isDemonstrationData,
    statusLabel,
    feed,
    feedReady,
    isLoading,
    error,
    freshCount,
    viewportApplied,
    setMapViewport,
    loadFreshVessels,
  };
}
