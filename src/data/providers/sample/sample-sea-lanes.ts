import type { GeoPoint } from "@/domain/models";
import { PORT_COORDS } from "./sample-ports";

/**
 * Demonstration sea lanes for the sample map.
 * Waypoints stay in open water so demo routes and ships do not cut across land.
 */
const SEA = {
  elbe: { longitude: 8.55, latitude: 54.02 },
  germanBight: { longitude: 6.6, latitude: 54.25 },
  northSea: { longitude: 3.35, latitude: 52.55 },
  scheldt: { longitude: 3.15, latitude: 51.55 },
  dover: { longitude: 1.45, latitude: 51.02 },
  channel: { longitude: -1.9, latitude: 50.05 },
  ushant: { longitude: -5.7, latitude: 48.35 },
  biscayNorth: { longitude: -7.4, latitude: 46.3 },
  biscay: { longitude: -9.4, latitude: 44.3 },
  finisterre: { longitude: -9.95, latitude: 42.7 },
  portugal: { longitude: -10.15, latitude: 39.1 },
  stVincent: { longitude: -9.35, latitude: 36.75 },
  cadiz: { longitude: -7.05, latitude: 36.35 },
  gibraltar: { longitude: -5.55, latitude: 35.92 },
  alboran: { longitude: -2.7, latitude: 36.05 },
  westMed: { longitude: 2.6, latitude: 37.05 },
  balearic: { longitude: 5.4, latitude: 38.15 },
  sardiniaWest: { longitude: 7.6, latitude: 38.55 },
  sicilyChannel: { longitude: 12.15, latitude: 37.05 },
  ionian: { longitude: 17.9, latitude: 36.35 },
  creteSouth: { longitude: 24.1, latitude: 34.55 },
  aegean: { longitude: 25.15, latitude: 37.55 },
  piraeusApproach: { longitude: 23.72, latitude: 37.62 },
  dardanelles: { longitude: 26.15, latitude: 40.0 },
  marmara: { longitude: 28.05, latitude: 40.72 },
  alexandriaApproach: { longitude: 29.55, latitude: 31.55 },
  suezNorth: { longitude: 32.35, latitude: 31.45 },
  suezSouth: { longitude: 32.55, latitude: 29.85 },
  redSea: { longitude: 38.1, latitude: 20.2 },
  babElMandeb: { longitude: 43.4, latitude: 12.55 },
  arabianSea: { longitude: 59.5, latitude: 14.2 },
  hormuz: { longitude: 56.7, latitude: 26.35 },
  gulfApproach: { longitude: 55.4, latitude: 25.35 },
  indianOcean: { longitude: 80.0, latitude: 5.4 },
  malacca: { longitude: 103.4, latitude: 1.45 },
  southChinaSea: { longitude: 114.2, latitude: 14.8 },
  taiwanStrait: { longitude: 119.6, latitude: 24.4 },
  pacificWest: { longitude: 145.0, latitude: 32.0 },
  pacificMid: { longitude: 175.0, latitude: 34.5 },
  pacificDateLine: { longitude: 180.0, latitude: 35.0 },
  pacificEast: { longitude: -155.0, latitude: 35.5 },
  pacificApproach: { longitude: -130.0, latitude: 34.8 },
} as const satisfies Record<string, GeoPoint>;

type Region =
  | "nw_europe"
  | "gibraltar"
  | "west_med"
  | "east_med"
  | "red_sea"
  | "gulf"
  | "asia"
  | "us_west";

const PORT_REGION: Record<string, Region> = {
  "port-rotterdam": "nw_europe",
  "port-hamburg": "nw_europe",
  "port-antwerp": "nw_europe",
  "port-algeciras": "gibraltar",
  "port-piraeus": "east_med",
  "port-istanbul": "east_med",
  "port-alexandria": "east_med",
  "port-said": "red_sea",
  "port-jebel-ali": "gulf",
  "port-singapore": "asia",
  "port-shanghai": "asia",
  "port-los-angeles": "us_west",
};

const ATLANTIC_TO_GIBRALTAR: GeoPoint[] = [
  SEA.dover,
  SEA.channel,
  SEA.ushant,
  SEA.biscayNorth,
  SEA.biscay,
  SEA.finisterre,
  SEA.portugal,
  SEA.stVincent,
  SEA.cadiz,
  SEA.gibraltar,
];

const GIBRALTAR_TO_EAST_MED: GeoPoint[] = [
  SEA.gibraltar,
  SEA.alboran,
  SEA.westMed,
  SEA.balearic,
  SEA.sardiniaWest,
  SEA.sicilyChannel,
  SEA.ionian,
  SEA.creteSouth,
];

const SUEZ_TO_GULF: GeoPoint[] = [
  SEA.suezNorth,
  SEA.suezSouth,
  SEA.redSea,
  SEA.babElMandeb,
  SEA.arabianSea,
  SEA.hormuz,
  SEA.gulfApproach,
];

const GULF_TO_ASIA: GeoPoint[] = [
  SEA.gulfApproach,
  SEA.arabianSea,
  SEA.indianOcean,
  SEA.malacca,
];

function portPoint(portId: string): GeoPoint {
  const point = PORT_COORDS[portId];
  if (!point) {
    throw new Error(`Unknown sample port: ${portId}`);
  }
  return point;
}

function portExit(portId: string): GeoPoint[] {
  switch (portId) {
    case "port-hamburg":
      return [SEA.elbe, SEA.germanBight, SEA.northSea];
    case "port-antwerp":
      return [SEA.scheldt, SEA.northSea];
    case "port-rotterdam":
      return [SEA.northSea];
    case "port-algeciras":
      return [SEA.gibraltar];
    case "port-piraeus":
      return [SEA.piraeusApproach];
    case "port-istanbul":
      return [SEA.marmara, SEA.dardanelles, SEA.aegean];
    case "port-alexandria":
      return [SEA.alexandriaApproach];
    case "port-said":
      return [SEA.suezNorth];
    case "port-jebel-ali":
      return [SEA.gulfApproach];
    case "port-singapore":
      return [SEA.malacca];
    case "port-shanghai":
      return [SEA.taiwanStrait, SEA.southChinaSea];
    case "port-los-angeles":
      return [SEA.pacificApproach];
    default:
      return [];
  }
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

function densify(points: GeoPoint[], stepsPerLeg = 3): GeoPoint[] {
  if (points.length < 2) return [...points];
  const out: GeoPoint[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const from = points[i];
    const to = points[i + 1];
    const dLon = shortestLonDelta(from.longitude, to.longitude);
    for (let step = 0; step < stepsPerLeg; step++) {
      const t = step / stepsPerLeg;
      out.push({
        longitude: normalizeLon(from.longitude + dLon * t),
        latitude: from.latitude + (to.latitude - from.latitude) * t,
      });
    }
  }
  out.push(points[points.length - 1]);
  return out;
}

function uniquePush(path: GeoPoint[], points: GeoPoint[]): void {
  for (const point of points) {
    const last = path[path.length - 1];
    if (
      last &&
      Math.abs(last.longitude - point.longitude) < 0.001 &&
      Math.abs(last.latitude - point.latitude) < 0.001
    ) {
      continue;
    }
    path.push(point);
  }
}

function laneBetween(originPortId: string, destinationPortId: string): GeoPoint[] {
  const originRegion = PORT_REGION[originPortId];
  const destRegion = PORT_REGION[destinationPortId];
  const path: GeoPoint[] = [portPoint(originPortId)];
  uniquePush(path, portExit(originPortId));

  const goingEastFromEurope =
    originRegion === "nw_europe" || originRegion === "gibraltar";
  const destNeedsAtlantic =
    destRegion === "gibraltar" ||
    destRegion === "west_med" ||
    destRegion === "east_med" ||
    destRegion === "red_sea" ||
    destRegion === "gulf" ||
    destRegion === "asia";

  if (originRegion === "nw_europe" && destinationPortId === "port-hamburg") {
    uniquePush(path, [SEA.germanBight, SEA.elbe]);
  } else if (originRegion === "nw_europe" && destRegion === "nw_europe") {
    uniquePush(path, portExit(destinationPortId).slice().reverse());
  } else if (originRegion === "nw_europe" && destNeedsAtlantic) {
    uniquePush(path, ATLANTIC_TO_GIBRALTAR);
    if (destRegion !== "gibraltar") {
      uniquePush(path, GIBRALTAR_TO_EAST_MED);
    }
    if (destRegion === "red_sea" || destRegion === "gulf" || destRegion === "asia") {
      uniquePush(path, [SEA.alexandriaApproach, SEA.suezNorth]);
    }
    if (destRegion === "gulf" || destRegion === "asia") {
      uniquePush(path, SUEZ_TO_GULF);
    }
    if (destRegion === "asia") {
      uniquePush(path, GULF_TO_ASIA);
    }
  } else if (originRegion === "gibraltar" && destRegion === "nw_europe") {
    uniquePush(path, [...ATLANTIC_TO_GIBRALTAR].reverse());
    uniquePush(path, portExit(destinationPortId).slice().reverse());
  } else if (originRegion === "gibraltar" && destRegion === "east_med") {
    uniquePush(path, GIBRALTAR_TO_EAST_MED);
  } else if (originRegion === "east_med" && destRegion === "gibraltar") {
    uniquePush(path, [...GIBRALTAR_TO_EAST_MED].reverse());
  } else if (originRegion === "east_med" && destRegion === "east_med") {
    if (originPortId === "port-istanbul" || destinationPortId === "port-istanbul") {
      uniquePush(path, [SEA.aegean, SEA.piraeusApproach]);
    } else {
      uniquePush(path, [SEA.creteSouth]);
    }
  } else if (originRegion === "east_med" && destRegion === "red_sea") {
    uniquePush(path, [SEA.alexandriaApproach, SEA.suezNorth]);
  } else if (originRegion === "red_sea" && destRegion === "gulf") {
    uniquePush(path, SUEZ_TO_GULF);
  } else if (originRegion === "gulf" && destRegion === "gibraltar") {
    uniquePush(path, [...SUEZ_TO_GULF].reverse());
    uniquePush(path, [SEA.creteSouth, ...[...GIBRALTAR_TO_EAST_MED].reverse()]);
  } else if (originRegion === "gulf" && destRegion === "asia") {
    uniquePush(path, GULF_TO_ASIA);
  } else if (originRegion === "asia" && destRegion === "asia") {
    uniquePush(path, [SEA.southChinaSea, SEA.taiwanStrait]);
  } else if (originRegion === "asia" && destRegion === "us_west") {
    uniquePush(path, [
      SEA.pacificWest,
      SEA.pacificMid,
      SEA.pacificDateLine,
      SEA.pacificEast,
      SEA.pacificApproach,
    ]);
  } else if (goingEastFromEurope && destRegion === "us_west") {
    uniquePush(path, ATLANTIC_TO_GIBRALTAR);
  }

  uniquePush(path, portExit(destinationPortId).slice().reverse());
  uniquePush(path, [portPoint(destinationPortId)]);
  return densify(path);
}

/** Build a sample sea path through optional via ports. */
export function buildSampleSeaPath(
  originPortId: string,
  destinationPortId: string,
  via: string[] = [],
): GeoPoint[] {
  const stops = [originPortId, ...via, destinationPortId];
  const path: GeoPoint[] = [];
  for (let i = 0; i < stops.length - 1; i++) {
    const leg = laneBetween(stops[i], stops[i + 1]);
    if (i > 0) leg.shift();
    uniquePush(path, leg);
  }
  return path;
}
