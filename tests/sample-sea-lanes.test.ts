import { describe, expect, it } from "vitest";
import { SAMPLE_ROUTES, SAMPLE_VESSELS } from "@/data/providers/sample/sample-vessels";
import type { GeoPoint } from "@/domain/models";

function inlandIberia(point: GeoPoint): boolean {
  return (
    point.longitude > -8.2 &&
    point.longitude < 2.5 &&
    point.latitude > 37.2 &&
    point.latitude < 43.2
  );
}

function inlandFrance(point: GeoPoint): boolean {
  return (
    point.longitude > -1.0 &&
    point.longitude < 6.5 &&
    point.latitude > 43.8 &&
    point.latitude < 49.5
  );
}

function onLandShortcut(point: GeoPoint): boolean {
  return inlandIberia(point) || inlandFrance(point);
}

describe("sample sea lanes", () => {
  it("keeps demonstration routes off inland France and Iberia", () => {
    for (const route of SAMPLE_ROUTES) {
      const inland = route.waypoints.filter(onLandShortcut);
      expect(inland, route.id).toEqual([]);
    }
  });

  it("keeps underway sample vessels off inland France and Iberia", () => {
    for (const vessel of SAMPLE_VESSELS) {
      if (vessel.status !== "underway") continue;
      expect(onLandShortcut(vessel.position), vessel.name).toBe(false);
    }
  });

  it("routes Rotterdam to Alexandria west of Iberia", () => {
    const route = SAMPLE_ROUTES.find((item) => item.id === "rte-rotterdam-alexandria");
    expect(route).toBeTruthy();
    expect(route?.waypoints.some((point) => point.longitude < -8)).toBe(true);
  });
});
