"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AiAssistantBar } from "@/components/ai/AiAssistantBar";
import { MapAccountBar } from "@/components/account/MapAccountBar";
import { PortDetailPanel } from "@/components/port/PortDetailPanel";
import { RouteSearchSummary } from "@/components/search/RouteSearchSummary";
import { MapFullscreenControl } from "@/components/map/MapFullscreenControl";
import { MapSeaWaveOverlay } from "@/components/map/MapSeaWaveOverlay";
import { PortHoverCard, VesselHoverCard } from "@/components/vessel/VesselHoverCard";
import { VesselDetailPanel } from "@/components/vessel/VesselDetailPanel";
import { DemoOperatorControls } from "@/components/demo/DemoOperatorControls";
import { AisStatusChip } from "@/components/map/AisStatusChip";
import { AppearanceToggle } from "@/components/ui/AppearanceToggle";
import {
  RouteSearchProvider,
  useRouteSearch,
} from "@/context/RouteSearchContext";
import { VisualThemeProvider } from "@/context/VisualThemeContext";
import { useUiAppearance } from "@/context/UiAppearanceContext";
import { useMapInteraction } from "@/hooks/useMapInteraction";
import { useMaritimeData } from "@/hooks/useMaritimeData";
import { DEFAULT_MAP_FOUNDATION_ID } from "@/lib/map/mapFoundations";
import { EASTERN_MED_MAP_VIEW } from "@/lib/map/style";
import { resolveVisualTheme } from "@/lib/map/visualThemes";
import { mapThemeForAppearance } from "@/lib/ui/appearance";
import { startCommercialWorkflow } from "@/lib/commercial/intent";
import {
  createMapChromeUiState,
  enterMapFullscreen,
  exitMapFullscreen,
  handleMapChromeEscape,
  isSearchChromeVisible,
  setSummaryCollapsed,
} from "@/lib/map/mapChromeUi";
import type { Port, Vessel } from "@/domain/models";
import {
  createIdleSearchState,
  isCompleteRouteSearch,
} from "@/domain/search/types";

const MaritimeMap = dynamic(
  () => import("@/components/map/MaritimeMap").then((mod) => mod.MaritimeMap),
  {
    ssr: false,
    loading: () => (
      <div
        className="absolute inset-0 z-0 flex items-center justify-center text-sm"
        style={{
          background: "var(--background, #7eb6d4)",
          color: "var(--cc-muted, #475569)",
        }}
      >
        Loading maritime map…
      </div>
    ),
  },
);

export function LandingExperience() {
  return (
    <RouteSearchProvider>
      <VisualThemeProvider>
        <LandingExperienceInner />
      </VisualThemeProvider>
    </RouteSearchProvider>
  );
}

function LandingExperienceInner() {
  const {
    vessels,
    ports,
    routes,
    feed,
    feedReady,
    isLoading,
    error,
    setMapViewport,
    isDemonstrationData,
    freshCount,
    viewportApplied,
    loadFreshVessels,
  } = useMaritimeData();
  const {
    search,
    isSearching,
    runQuery,
    clearSearch,
    selectDestination,
    selectRoute,
    refreshRelevance,
    relevantIdSet,
  } = useRouteSearch();

  const mapInitialView = EASTERN_MED_MAP_VIEW;
  const {
    selection,
    hover,
    selectVessel,
    selectPort,
    clearSelection,
    setHoverTarget,
    clearHover,
  } = useMapInteraction();
  const vesselHydratedRef = useRef(false);
  const routeParamsClearedRef = useRef(false);
  const userMovedMapRef = useRef(false);
  const autoFitDoneRef = useRef(false);
  const searchStatusRef = useRef(search.status);

  const searchActive = isCompleteRouteSearch(search);
  const nearbyActive = search.status === "nearby";

  const mapPorts = useMemo(() => {
    const byId = new Map<string, Port>();
    for (const port of ports) byId.set(port.id, port);
    if (searchActive) {
      if (search.origin) byId.set(search.origin.id, search.origin);
      if (search.destination) byId.set(search.destination.id, search.destination);
      for (const opt of search.destinationOptions ?? []) {
        byId.set(opt.port.id, opt.port);
      }
    }
    return Array.from(byId.values());
  }, [
    ports,
    searchActive,
    search.origin,
    search.destination,
    search.destinationOptions,
  ]);

  const mapVessels = useMemo(() => {
    if (!nearbyActive) return vessels;
    const ids = new Set(search.relevantVesselIds);
    return vessels.filter((vessel) => ids.has(vessel.id));
  }, [nearbyActive, vessels, search.relevantVesselIds]);

  const candidatePortIds = useMemo(() => {
    if (!searchActive || !search.destinationOptions?.length) return [];
    return search.destinationOptions
      .map((o) => o.port.id)
      .filter((id) => id !== search.destination?.id);
  }, [searchActive, search.destinationOptions, search.destination?.id]);

  const [highlightCandidatePortId, setHighlightCandidatePortId] = useState<
    string | null
  >(null);
  const [mapChrome, setMapChrome] = useState(createMapChromeUiState);
  const searchChromeVisible = isSearchChromeVisible(mapChrome);
  const { appearance } = useUiAppearance();
  const theme = resolveVisualTheme(mapThemeForAppearance(appearance));
  const [focusPort, setFocusPort] = useState<{
    longitude: number;
    latitude: number;
    zoom?: number;
    token: number;
  } | null>(null);
  const [fitVesselBounds, setFitVesselBounds] = useState<{
    west: number;
    south: number;
    east: number;
    north: number;
    token: number;
  } | null>(null);
  const [showingLiveVessels, setShowingLiveVessels] = useState(false);

  const focusMapOnPort = useCallback((port: Port) => {
    setFocusPort({
      longitude: port.position.longitude,
      latitude: port.position.latitude,
      zoom: 7.2,
      token: Date.now(),
    });
  }, []);

  const fitMapToVessels = useCallback((fresh: Vessel[]) => {
    if (fresh.length === 0) return;
    const lats = fresh.map((vessel) => vessel.position.latitude);
    const lons = fresh.map((vessel) => vessel.position.longitude);
    const south = Math.min(...lats);
    const north = Math.max(...lats);
    const west = Math.min(...lons);
    const east = Math.max(...lons);
    setFitVesselBounds({
      west: west === east ? west - 0.4 : west,
      south: south === north ? south - 0.3 : south,
      east: west === east ? east + 0.4 : east,
      north: south === north ? north + 0.3 : north,
      token: Date.now(),
    });
  }, []);

  const showLiveVessels = useCallback(async () => {
    setShowingLiveVessels(true);
    try {
      const fresh = await loadFreshVessels();
      fitMapToVessels(fresh);
    } finally {
      setShowingLiveVessels(false);
    }
  }, [fitMapToVessels, loadFreshVessels]);

  const markUserMovedMap = useCallback(() => {
    userMovedMapRef.current = true;
  }, []);

  const portsById = useMemo(() => {
    const map = new Map(mapPorts.map((p) => [p.id, p]));
    return map;
  }, [mapPorts]);

  const selectedVessel =
    selection.kind === "vessel" && selection.id
      ? (vessels.find((v) => v.id === selection.id) ?? null)
      : null;
  const selectedPort =
    selection.kind === "port" && selection.id
      ? (portsById.get(selection.id) ?? null)
      : null;

  const hoveredVessel =
    hover.kind === "vessel" && hover.id
      ? (vessels.find((v) => v.id === hover.id) ?? null)
      : null;
  const hoveredPort =
    hover.kind === "port" && hover.id
      ? (portsById.get(hover.id) ?? null)
      : null;

  const onVesselHover = useCallback(
    (id: string | null, x: number, y: number) => {
      if (!id) {
        clearHover();
        return;
      }
      setHoverTarget({ kind: "vessel", id, x, y });
    },
    [clearHover, setHoverTarget],
  );

  const onPortHover = useCallback(
    (id: string | null, x: number, y: number) => {
      if (!id) {
        clearHover();
        return;
      }
      setHoverTarget({ kind: "port", id, x, y });
    },
    [clearHover, setHoverTarget],
  );

  const handleSearchSubmit = useCallback(
    async (query: string) => {
      autoFitDoneRef.current = true;
      const result = await runQuery(query, vessels);
      if (result?.status === "nearby" && result.origin) {
        focusMapOnPort(result.origin);
      }
    },
    [runQuery, vessels, focusMapOnPort],
  );

  useEffect(() => {
    searchStatusRef.current = search.status;
  }, [search.status]);

  // After the first viewport-filtered AIS batch, fit once if the opening view is empty.
  useEffect(() => {
    if (autoFitDoneRef.current) return;
    if (isDemonstrationData || isLoading || !feedReady || !viewportApplied) return;
    if (searchStatusRef.current !== "idle" || userMovedMapRef.current) {
      autoFitDoneRef.current = true;
      return;
    }
    if (vessels.length > 0) {
      autoFitDoneRef.current = true;
      return;
    }
    if (freshCount <= 0) return;

    autoFitDoneRef.current = true;
    void (async () => {
      const fresh = await loadFreshVessels();
      if (userMovedMapRef.current || searchStatusRef.current !== "idle") return;
      fitMapToVessels(fresh);
    })();
  }, [
    feedReady,
    fitMapToVessels,
    freshCount,
    isDemonstrationData,
    isLoading,
    loadFreshVessels,
    vessels.length,
    viewportApplied,
  ]);

  // Fresh load / refresh must stay on the default ship view.
  useEffect(() => {
    if (routeParamsClearedRef.current) return;
    routeParamsClearedRef.current = true;
    const url = new URL(window.location.href);
    const hadRouteParams =
      url.searchParams.has("q") ||
      url.searchParams.has("from") ||
      url.searchParams.has("to");
    if (!hadRouteParams) return;
    url.searchParams.delete("q");
    url.searchParams.delete("from");
    url.searchParams.delete("to");
    window.history.replaceState({}, "", url.pathname + url.search);
  }, []);

  useEffect(() => {
    if (vesselHydratedRef.current || isLoading || vessels.length === 0) return;
    const vesselId = new URL(window.location.href).searchParams.get("vessel");
    vesselHydratedRef.current = true;
    if (vesselId) selectVessel(vesselId);
  }, [isLoading, vessels, selectVessel]);

  // Recalculate corridor / nearby relevance when the vessel snapshot updates.
  useEffect(() => {
    if (search.status !== "active" && search.status !== "nearby") return;
    refreshRelevance(vessels);
  }, [vessels, search.status, refreshRelevance]);

  const drawerOpen = Boolean(selectedVessel || selectedPort);

  useEffect(() => {
    document.documentElement.classList.toggle("cc-drawer-open", drawerOpen);
    return () => document.documentElement.classList.remove("cc-drawer-open");
  }, [drawerOpen]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setMapChrome((prev) =>
        handleMapChromeEscape(prev, { drawerOrModalOpen: drawerOpen }),
      );
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawerOpen]);

  const routeRole =
    selectedPort && searchActive
      ? selectedPort.id === search.origin?.id
        ? "origin"
        : selectedPort.id === search.destination?.id
          ? "destination"
          : null
      : null;

  const beginCommercial = useCallback(
    (workflow: "price" | "reservation") => {
      const contextSearch =
        isCompleteRouteSearch(search)
          ? search
          : {
              ...createIdleSearchState(),
              status: "idle" as const,
              originalQuery: search.originalQuery || "",
            };
      void startCommercialWorkflow({
        workflow,
        search: contextSearch,
        selectedVessel: selectedVessel,
        selectedPort: selectedPort,
      });
    },
    [search, selectedVessel, selectedPort],
  );

  return (
    <div
      className="relative h-dvh w-full overflow-hidden"
      style={{ background: "var(--background, #7eb6d4)" }}
    >
      {!isLoading && !error ? (
        <MaritimeMap
          key={`${DEFAULT_MAP_FOUNDATION_ID}:${theme.id}`}
          vessels={mapVessels}
          ports={mapPorts}
          routes={routes}
          allowDemoAnimation={isDemonstrationData}
          initialView={mapInitialView}
          corridor={searchActive ? search.corridor : null}
          originPortId={searchActive ? search.origin?.id : null}
          destinationPortId={searchActive ? search.destination?.id : null}
          candidatePortIds={candidatePortIds}
          highlightCandidatePortId={highlightCandidatePortId}
          relevantVesselIds={
            searchActive || nearbyActive ? search.relevantVesselIds : []
          }
          searchActive={searchActive}
          selectedVesselId={selectedVessel?.id ?? null}
          visualTheme={theme}
          mapFoundationId={DEFAULT_MAP_FOUNDATION_ID}
          labelLanguage={
            searchActive ? search.parsed?.detectedLanguage ?? null : null
          }
          focusPort={focusPort}
          fitVesselBounds={fitVesselBounds}
          onVesselHover={onVesselHover}
          onPortHover={onPortHover}
          onVesselClick={selectVessel}
          onPortClick={selectPort}
          onMapClick={clearSelection}
          onViewportChange={setMapViewport}
          onUserCameraChange={markUserMovedMap}
        />
      ) : null}

      {isLoading ? (
        <div
          className="absolute inset-0 z-10 flex items-center justify-center text-sm"
          style={{
            background: "var(--background, #7eb6d4)",
            color: "var(--cc-muted, #475569)",
          }}
        >
          Preparing maritime view…
        </div>
      ) : null}

      {error ? (
        <div className="absolute inset-0 z-10 flex items-center justify-center px-6">
          <div className="max-w-md rounded-2xl border border-rose-400/20 bg-rose-950/50 p-5 text-sm text-rose-100 backdrop-blur">
            <p className="font-medium">Could not load maritime data</p>
            <p className="mt-1 text-rose-100/70">{error}</p>
          </div>
        </div>
      ) : null}

      <div
        className="pointer-events-none absolute inset-0 z-[1]"
        style={{
          background: `radial-gradient(ellipse at center, transparent 55%, var(--cc-vignette, rgba(7,16,24,0.28)) 100%)`,
        }}
      />
      <MapSeaWaveOverlay active={theme.id === "day-view"} />

      <MapFullscreenControl
        fullscreen={mapChrome.mapFullscreen}
        onEnter={() => setMapChrome((s) => enterMapFullscreen(s))}
        onExit={() => setMapChrome((s) => exitMapFullscreen(s))}
      />

      {searchChromeVisible ? (
        <div className="pointer-events-none absolute inset-x-0 top-0 z-30">
          <div className="pointer-events-auto flex items-center justify-between gap-3 px-3 pt-3 pr-20 sm:px-4 sm:pt-4 sm:pr-24">
            <Link
              href="/"
              className="rounded-full border px-3 py-1 font-[family-name:var(--font-fraunces)] text-sm tracking-tight backdrop-blur-md"
              style={{
                borderColor: "var(--cc-chrome-border, rgba(255,255,255,0.12))",
                background: "var(--cc-glass, rgba(8,16,28,0.72))",
                color: "var(--cc-title, #fff)",
              }}
            >
              CargoConnect
            </Link>
            <MapAccountBar />
          </div>
          <div className="mt-2 flex justify-center px-3">
            <div className="pointer-events-auto w-full max-w-xl">
              <AiAssistantBar
                embedded
                onSubmit={handleSearchSubmit}
                isSearching={isSearching}
                hideSuggestions={searchActive || nearbyActive}
                submittedQuery={search.status === "idle" ? "" : search.originalQuery}
              />
            </div>
          </div>
          {feedReady &&
          !isDemonstrationData &&
          vessels.length === 0 &&
          search.status === "idle" ? (
            <div className="mt-3 flex justify-center px-6">
              <div
                className="pointer-events-auto max-w-md rounded-2xl border px-4 py-3 text-center text-sm backdrop-blur-md"
                style={{
                  borderColor: "var(--cc-chrome-border, rgba(255,255,255,0.12))",
                  background: "var(--cc-glass, rgba(8,16,28,0.72))",
                  color: "var(--cc-title, #e8eef5)",
                }}
              >
                {freshCount > 0 ? (
                  <>
                    <p>No vessel positions in this view.</p>
                    <button
                      type="button"
                      onClick={() => void showLiveVessels()}
                      disabled={showingLiveVessels}
                      className="mt-2 rounded-full border px-3 py-1 text-[11px] font-semibold tracking-wide transition hover:opacity-90 disabled:opacity-50"
                      style={{
                        borderColor: "var(--cc-chrome-border, rgba(255,255,255,0.12))",
                        background: "var(--cc-cta-bg, rgba(45,212,191,0.9))",
                        color: "var(--cc-cta-fg, #042f2e)",
                      }}
                    >
                      {showingLiveVessels ? "Finding live vessels…" : "Show live vessels"}
                    </button>
                  </>
                ) : (
                  <p>
                    {feed.availability === "unavailable" || feed.source === "none"
                      ? "No live vessel positions are available."
                      : feed.availability === "disconnected"
                        ? "AISStream disconnected. No fresh vessel positions are available."
                        : feed.availability === "connecting"
                          ? "AISStream connecting. No fresh vessel positions yet."
                          : "AISStream has no fresh vessel positions."}
                  </p>
                )}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {searchChromeVisible ? (
        <RouteSearchSummary
            search={search}
            onClear={clearSearch}
            collapsed={mapChrome.summaryCollapsed}
            onCollapsedChange={(collapsed) =>
              setMapChrome((s) => setSummaryCollapsed(s, collapsed))
            }
            onSelectRoute={(originId, destinationId) =>
              selectRoute(originId, destinationId, vessels)
            }
            onSelectDestination={(portId) => {
              selectDestination(portId, vessels);
              const port = search.destinationOptions?.find(
                (o) => o.port.id === portId,
              )?.port;
              if (port) focusMapOnPort(port);
            }}
            onSelectOrigin={(portId) => {
              if (!search.destination) return;
              selectRoute(portId, search.destination.id, vessels);
              const port = search.originOptions?.find(
                (o) => o.port.id === portId,
              )?.port;
              if (port) focusMapOnPort(port);
            }}
            onHoverCandidate={setHighlightCandidatePortId}
            onFocusPort={focusMapOnPort}
          />
      ) : null}

      {feedReady && searchChromeVisible ? (
        <div className="pointer-events-none absolute bottom-24 left-4 z-10">
          <AisStatusChip
            feed={feed}
            visibleVessels={vessels.length}
            demonstration={isDemonstrationData}
          />
        </div>
      ) : null}

      {hoveredVessel && !selectedVessel ? (
        <VesselHoverCard
          vessel={hoveredVessel}
          originName={
            hoveredVessel.originPortId
              ? portsById.get(hoveredVessel.originPortId)?.name
              : undefined
          }
          destinationName={
            hoveredVessel.destinationPortId
              ? portsById.get(hoveredVessel.destinationPortId)?.name
              : undefined
          }
          x={hover.x}
          y={hover.y}
        />
      ) : null}

      {hoveredPort && !selectedPort && hover.kind === "port" ? (
        <PortHoverCard port={hoveredPort} x={hover.x} y={hover.y} />
      ) : null}

      <VesselDetailPanel
        vessel={selectedVessel}
        origin={
          selectedVessel?.originPortId
            ? portsById.get(selectedVessel.originPortId)
            : undefined
        }
        destination={
          selectedVessel?.destinationPortId
            ? portsById.get(selectedVessel.destinationPortId)
            : undefined
        }
        open={Boolean(selectedVessel)}
        onClose={clearSelection}
        routeContext={
          searchActive && search.origin && search.destination
            ? {
                originName: search.origin.name,
                destinationName: search.destination.name,
                isRelevant: selectedVessel
                  ? relevantIdSet.has(selectedVessel.id)
                  : false,
              }
            : null
        }
        hasActiveSearch={searchActive}
        onCheckPrice={() => beginCommercial("price")}
        onMakeReservation={() => beginCommercial("reservation")}
        projectCargoHref={
          selectedVessel
            ? `/project-cargo/requests/new?vessel=${encodeURIComponent(selectedVessel.id)}${
                searchActive && search.origin && search.destination
                  ? `&origin=${encodeURIComponent(search.origin.id)}&destination=${encodeURIComponent(search.destination.id)}&q=${encodeURIComponent(search.originalQuery || "")}`
                  : ""
              }`
            : undefined
        }
      />

      <PortDetailPanel
        port={selectedPort}
        open={Boolean(selectedPort)}
        onClose={clearSelection}
        routeRole={routeRole}
        hasActiveSearch={searchActive}
        onCheckPrice={() => beginCommercial("price")}
        onMakeReservation={() => beginCommercial("reservation")}
      />

      {searchChromeVisible ? <DemoOperatorControls variant="map" /> : null}
      {searchChromeVisible ? (
        <div className="pointer-events-auto absolute bottom-4 left-4 z-30 flex items-center gap-2">
          <AppearanceToggle />
          <Link
            href="/project-cargo"
            className="rounded-full border px-2.5 py-1 text-[10px] backdrop-blur-md"
            style={{
              borderColor: "var(--cc-chrome-border, rgba(255,255,255,0.12))",
              background: "var(--cc-glass, rgba(8,16,28,0.72))",
              color: "var(--cc-title, #e8eef5)",
            }}
          >
            Project cargo
          </Link>
        </div>
      ) : null}
    </div>
  );
}
