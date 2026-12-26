import type { GeoPoint, Vessel } from "@/domain/models";
import { segmentStaysOnNavigableWater } from "@/lib/geo/navigableWater";

/** Visual travel time between two confirmed AIS reports. */
export const LIVE_AIS_ANIMATION_MS = 6_000;

export interface LiveMotionTrack {
  confirmedLat: number;
  confirmedLon: number;
  confirmedAt: string;
  fromLat: number;
  fromLon: number;
  startedAtMs: number;
  animate: boolean;
}

function shortestLonDelta(from: number, to: number): number {
  let delta = to - from;
  while (delta > 180) delta -= 360;
  while (delta < -180) delta += 360;
  return delta;
}

function normalizeLon(lon: number): number {
  let value = lon;
  while (value > 180) value -= 360;
  while (value < -180) value += 360;
  return value;
}

export function displayedLivePosition(
  track: LiveMotionTrack,
  nowMs: number,
): GeoPoint {
  if (!track.animate) {
    return { latitude: track.confirmedLat, longitude: track.confirmedLon };
  }
  const t = Math.min(
    1,
    Math.max(0, (nowMs - track.startedAtMs) / LIVE_AIS_ANIMATION_MS),
  );
  if (t >= 1) {
    return { latitude: track.confirmedLat, longitude: track.confirmedLon };
  }
  const dLon = shortestLonDelta(track.fromLon, track.confirmedLon);
  return {
    latitude: track.fromLat + (track.confirmedLat - track.fromLat) * t,
    longitude: normalizeLon(track.fromLon + dLon * t),
  };
}

/**
 * Advance live tracks from confirmed AIS reports.
 * A repeated cached timestamp does not start a new movement.
 */
export function syncLiveMotionTracks(
  tracks: Map<string, LiveMotionTrack>,
  vessels: Vessel[],
  nowMs: number,
): void {
  const seen = new Set<string>();
  for (const vessel of vessels) {
    if (vessel.meta?.source !== "AISSTREAM") continue;
    const confirmedAt = vessel.meta.sourceTimestamp;
    if (!confirmedAt) continue;
    seen.add(vessel.id);
    const lat = vessel.position.latitude;
    const lon = vessel.position.longitude;
    const prev = tracks.get(vessel.id);
    if (!prev) {
      tracks.set(vessel.id, {
        confirmedLat: lat,
        confirmedLon: lon,
        confirmedAt,
        fromLat: lat,
        fromLon: lon,
        startedAtMs: nowMs,
        animate: false,
      });
      continue;
    }
    if (
      prev.confirmedAt === confirmedAt &&
      prev.confirmedLat === lat &&
      prev.confirmedLon === lon
    ) {
      continue;
    }
    const displayed = displayedLivePosition(prev, nowMs);
    const animate =
      (displayed.latitude !== lat || displayed.longitude !== lon) &&
      segmentStaysOnNavigableWater(displayed, {
        latitude: lat,
        longitude: lon,
      });
    tracks.set(vessel.id, {
      confirmedLat: lat,
      confirmedLon: lon,
      confirmedAt,
      fromLat: displayed.latitude,
      fromLon: displayed.longitude,
      startedAtMs: nowMs,
      animate,
    });
  }
  for (const id of [...tracks.keys()]) {
    if (!seen.has(id)) tracks.delete(id);
  }
}

export function applyLiveMotion(
  vessels: Vessel[],
  tracks: Map<string, LiveMotionTrack>,
  nowMs: number,
): Vessel[] {
  return vessels.map((vessel) => {
    const track = tracks.get(vessel.id);
    if (!track) return vessel;
    return { ...vessel, position: displayedLivePosition(track, nowMs) };
  });
}

export function anyLiveMotionActive(
  tracks: Map<string, LiveMotionTrack>,
  nowMs: number,
): boolean {
  for (const track of tracks.values()) {
    if (track.animate && nowMs - track.startedAtMs < LIVE_AIS_ANIMATION_MS) {
      return true;
    }
  }
  return false;
}
