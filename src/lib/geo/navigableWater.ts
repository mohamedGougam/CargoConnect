import type { GeoPoint } from "@/domain/models";
import landMask from "@/data/geo/ne_50m_land.json";
import seaportPoints from "@/data/geo/seaport-points.json";

type Ring = Array<[number, number]>;
type PolygonRings = Ring[];

interface LandPolygon {
  rings: PolygonRings;
  minLon: number;
  minLat: number;
  maxLon: number;
  maxLat: number;
}

const CLEARLY_INLAND_KM = 12;
const SEAPORT_RADIUS_KM = 18;
const EARTH_KM = 6371;

const CANAL_CORRIDORS: Array<{
  west: number;
  south: number;
  east: number;
  north: number;
}> = [
  // Suez Canal
  { west: 32.25, south: 29.85, east: 32.65, north: 31.35 },
  // Kiel Canal
  { west: 9.0, south: 53.85, east: 10.2, north: 54.4 },
  // Corinth Canal
  { west: 22.9, south: 37.9, east: 23.05, north: 37.96 },
  // Panama Canal
  { west: -80.0, south: 8.85, east: -79.5, north: 9.4 },
];

let cachedPolygons: LandPolygon[] | null = null;
const SEAPORTS = (
  seaportPoints as { points: Array<{ latitude: number; longitude: number }> }
).points;

function loadPolygons(): LandPolygon[] {
  if (cachedPolygons) return cachedPolygons;
  const features = (landMask as { features?: Array<{ geometry?: GeoJSONGeometry }> })
    .features ?? [];
  const polygons: LandPolygon[] = [];
  for (const feature of features) {
    const geometry = feature.geometry;
    if (!geometry) continue;
    if (geometry.type === "Polygon") {
      polygons.push(toLandPolygon(geometry.coordinates as Ring[]));
    } else if (geometry.type === "MultiPolygon") {
      for (const polygon of geometry.coordinates as Ring[][]) {
        polygons.push(toLandPolygon(polygon));
      }
    }
  }
  cachedPolygons = polygons;
  return polygons;
}

interface GeoJSONGeometry {
  type: string;
  coordinates: unknown;
}

function toLandPolygon(rings: Ring[]): LandPolygon {
  let minLon = 180;
  let minLat = 90;
  let maxLon = -180;
  let maxLat = -90;
  for (const ring of rings) {
    for (const [lon, lat] of ring) {
      if (lon < minLon) minLon = lon;
      if (lat < minLat) minLat = lat;
      if (lon > maxLon) maxLon = lon;
      if (lat > maxLat) maxLat = lat;
    }
  }
  return { rings, minLon, minLat, maxLon, maxLat };
}

function pointInRing(lon: number, lat: number, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const intersects =
      yi > lat !== yj > lat &&
      lon < ((xj - xi) * (lat - yi)) / (yj - yi + Number.EPSILON) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

function pointInPolygon(lon: number, lat: number, polygon: LandPolygon): boolean {
  if (
    lon < polygon.minLon ||
    lon > polygon.maxLon ||
    lat < polygon.minLat ||
    lat > polygon.maxLat
  ) {
    return false;
  }
  if (!polygon.rings[0] || !pointInRing(lon, lat, polygon.rings[0])) return false;
  for (let i = 1; i < polygon.rings.length; i++) {
    if (pointInRing(lon, lat, polygon.rings[i])) return false;
  }
  return true;
}

function containingLand(lon: number, lat: number): LandPolygon | null {
  for (const polygon of loadPolygons()) {
    if (pointInPolygon(lon, lat, polygon)) return polygon;
  }
  return null;
}

function haversineKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(a)));
}

function distanceToSegmentKm(
  lat: number,
  lon: number,
  a: [number, number],
  b: [number, number],
): number {
  const [lon1, lat1] = a;
  const [lon2, lat2] = b;
  const dx = lon2 - lon1;
  const dy = lat2 - lat1;
  const lengthSq = dx * dx + dy * dy;
  let t = 0;
  if (lengthSq > 0) {
    t = ((lon - lon1) * dx + (lat - lat1) * dy) / lengthSq;
    t = Math.max(0, Math.min(1, t));
  }
  return haversineKm(lat, lon, lat1 + t * dy, lon1 + t * dx);
}

function distanceToCoastKm(lon: number, lat: number, polygon: LandPolygon): number {
  let min = Number.POSITIVE_INFINITY;
  for (const ring of polygon.rings) {
    for (let i = 1; i < ring.length; i++) {
      const d = distanceToSegmentKm(lat, lon, ring[i - 1], ring[i]);
      if (d < min) min = d;
    }
  }
  return min;
}

function inCanalCorridor(lon: number, lat: number): boolean {
  return CANAL_CORRIDORS.some(
    (box) =>
      lon >= box.west && lon <= box.east && lat >= box.south && lat <= box.north,
  );
}

function nearSeaport(lat: number, lon: number): boolean {
  for (const port of SEAPORTS) {
    if (Math.abs(port.latitude - lat) > 0.25) continue;
    if (Math.abs(port.longitude - lon) > 0.35) continue;
    if (haversineKm(lat, lon, port.latitude, port.longitude) <= SEAPORT_RADIUS_KM) {
      return true;
    }
  }
  return false;
}

export function isOnLand(latitude: number, longitude: number): boolean {
  return containingLand(longitude, latitude) !== null;
}

/**
 * True when a reported position is usable for a vessel marker.
 * Open water, coastal ports, and canal corridors stay visible.
 * Coordinates are never shifted.
 */
export function isNavigableWater(latitude: number, longitude: number): boolean {
  return !isClearlyInland(latitude, longitude);
}

/** Inland enough that a ship icon would sit clearly on land. */
export function isClearlyInland(latitude: number, longitude: number): boolean {
  if (inCanalCorridor(longitude, latitude)) return false;
  if (nearSeaport(latitude, longitude)) return false;
  const land = containingLand(longitude, latitude);
  if (!land) return false;
  return distanceToCoastKm(longitude, latitude, land) > CLEARLY_INLAND_KM;
}

export function segmentStaysOnNavigableWater(
  from: GeoPoint,
  to: GeoPoint,
  samples = 12,
): boolean {
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const latitude = from.latitude + (to.latitude - from.latitude) * t;
    let dLon = to.longitude - from.longitude;
    while (dLon > 180) dLon -= 360;
    while (dLon < -180) dLon += 360;
    const longitude = from.longitude + dLon * t;
    if (!isNavigableWater(latitude, longitude) || isClearlyInland(latitude, longitude)) {
      return false;
    }
  }
  return true;
}
