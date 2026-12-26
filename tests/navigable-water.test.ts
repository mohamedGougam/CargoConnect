import { describe, expect, it } from "vitest";
import {
  isClearlyInland,
  isNavigableWater,
  segmentStaysOnNavigableWater,
} from "@/lib/geo/navigableWater";
import { applyPositionUpdate } from "@/server/maritime/ais/mergeVesselState";
import {
  applyLiveMotion,
  displayedLivePosition,
  syncLiveMotionTracks,
  type LiveMotionTrack,
} from "@/lib/map/liveVesselMotion";
import type { Vessel } from "@/domain/models";

describe("navigable water mask", () => {
  it("keeps Gibraltar, Algiers harbour, Rotterdam and Suez usable", () => {
    expect(isNavigableWater(35.95, -5.35)).toBe(true);
    expect(isClearlyInland(36.768, 3.07)).toBe(false);
    expect(isClearlyInland(51.95, 4.48)).toBe(false);
    expect(isClearlyInland(30.45, 32.35)).toBe(false);
  });

  it("rejects clearly inland Algeria and Madrid", () => {
    expect(isClearlyInland(32.49, 3.67)).toBe(true);
    expect(isClearlyInland(28.0, 2.8)).toBe(true);
    expect(isClearlyInland(40.42, -3.7)).toBe(true);
  });

  it("does not treat a Gibraltar to inland Algeria hop as a water segment", () => {
    expect(
      segmentStaysOnNavigableWater(
        { latitude: 35.95, longitude: -5.35 },
        { latitude: 36.75, longitude: 3.06 },
      ),
    ).toBe(true);
    expect(
      segmentStaysOnNavigableWater(
        { latitude: 35.95, longitude: -5.35 },
        { latitude: 28.0, longitude: 2.8 },
      ),
    ).toBe(false);
  });
});

describe("inland AIS rejection", () => {
  it("keeps the last valid water position and original timestamp", () => {
    const first = applyPositionUpdate(undefined, {
      mmsi: "241000001",
      latitude: 36.82,
      longitude: 3.06,
      receivedAt: "2026-12-26T10:00:00.000Z",
    });
    expect(first).not.toBeNull();
    const kept = applyPositionUpdate(first!, {
      mmsi: "241000001",
      latitude: 28.0,
      longitude: 2.8,
      receivedAt: "2026-12-26T10:05:00.000Z",
    });
    expect(kept?.latitude).toBe(36.82);
    expect(kept?.longitude).toBe(3.06);
    expect(kept?.lastPositionAt).toBe("2026-12-26T10:00:00.000Z");
  });

  it("hides a vessel whose first report is clearly inland", () => {
    expect(
      applyPositionUpdate(undefined, {
        mmsi: "241000002",
        latitude: 28.0,
        longitude: 2.8,
        receivedAt: "2026-12-26T10:00:00.000Z",
      }),
    ).toBeNull();
  });
});

function aisVessel(
  id: string,
  lat: number,
  lon: number,
  at: string,
): Vessel {
  return {
    id,
    name: id,
    type: "tanker",
    cargoCategory: "liquid_bulk",
    position: { latitude: lat, longitude: lon },
    status: "underway",
    meta: { source: "AISSTREAM", sourceTimestamp: at, freshness: "live" },
  };
}

describe("live AIS marker motion", () => {
  it("does not start movement when the same cached report is polled again", () => {
    const tracks = new Map<string, LiveMotionTrack>();
    const vessel = aisVessel("mmsi:1", 36.0, 3.0, "2026-12-26T10:00:00.000Z");
    syncLiveMotionTracks(tracks, [vessel], 1_000);
    const first = displayedLivePosition(tracks.get("mmsi:1")!, 1_000);
    syncLiveMotionTracks(tracks, [vessel], 4_000);
    const second = displayedLivePosition(tracks.get("mmsi:1")!, 4_000);
    expect(second).toEqual(first);
    expect(tracks.get("mmsi:1")?.animate).toBe(false);
  });

  it("moves only after a newer confirmed report", () => {
    const tracks = new Map<string, LiveMotionTrack>();
    syncLiveMotionTracks(
      tracks,
      [aisVessel("mmsi:1", 36.0, -5.4, "2026-12-26T10:00:00.000Z")],
      1_000,
    );
    syncLiveMotionTracks(
      tracks,
      [aisVessel("mmsi:1", 36.05, -5.2, "2026-12-26T10:01:00.000Z")],
      2_000,
    );
    const mid = applyLiveMotion(
      [aisVessel("mmsi:1", 36.05, -5.2, "2026-12-26T10:01:00.000Z")],
      tracks,
      5_000,
    )[0];
    expect(tracks.get("mmsi:1")?.confirmedAt).toBe("2026-12-26T10:01:00.000Z");
    expect(mid.position.longitude).toBeGreaterThan(-5.4);
    expect(mid.position.longitude).toBeLessThan(-5.2);
  });
});
