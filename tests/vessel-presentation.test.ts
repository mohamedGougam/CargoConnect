import { describe, expect, it } from "vitest";
import { vesselsToGeoJSON } from "@/lib/map/geo";
import {
  classifyVesselMotion,
  markerBearing,
} from "@/lib/maritime/vesselPresentation";
import type { Vessel } from "@/domain/models";

describe("provider-independent vessel presentation", () => {
  it("classifies movement from status and reported speed only", () => {
    expect(classifyVesselMotion({ status: "moored", speed: 12 })).toBe("moored");
    expect(classifyVesselMotion({ status: "at_anchor", speed: 0.2 })).toBe("anchored");
    expect(classifyVesselMotion({ status: "underway", speed: 11.4 })).toBe("underway");
    expect(classifyVesselMotion({ status: "underway", speed: 0.2 })).toBe("slow");
    expect(classifyVesselMotion({ status: "underway" })).toBe("underway");
    expect(classifyVesselMotion({ status: "unknown", speed: 8 })).toBe("underway");
    expect(classifyVesselMotion({ status: "unknown", speed: 0 })).toBe("slow");
    expect(classifyVesselMotion({ status: "unknown" })).toBe("unknown");
    expect(classifyVesselMotion({ status: "unknown", speed: 102.3 })).toBe("unknown");
  });

  it("rotates only when heading or course was reported", () => {
    expect(markerBearing({ heading: 90, course: 10 })).toEqual({
      bearing: 90,
      oriented: true,
    });
    expect(markerBearing({ heading: 511, course: 40 })).toEqual({
      bearing: 40,
      oriented: true,
    });
    expect(markerBearing({})).toEqual({ bearing: 0, oriented: false });
  });

  it("puts shape and motion on the map feature without a provider payload", () => {
    const feature = vesselsToGeoJSON([vessel()]).features[0];
    expect(feature?.properties.icon).toBe("cc-vessel-tanker");
    expect(feature?.properties.motion).toBe("underway");
    expect(feature?.properties.bearing).toBe(180);
    expect(feature?.properties.oriented).toBe(1);
    expect(feature?.properties).not.toHaveProperty("aisShipType");
  });
});

function vessel(): Vessel {
  return {
    id: "mmsi:123456789",
    name: "Example",
    type: "tanker",
    cargoCategory: "Tanker",
    position: { latitude: 35.95, longitude: -5.35 },
    course: 20,
    heading: 180,
    speed: 12,
    status: "underway",
    meta: {
      source: "AISSTREAM",
      sourceTimestamp: "2026-12-03T20:00:00.000Z",
      freshness: "live",
    },
  };
}
