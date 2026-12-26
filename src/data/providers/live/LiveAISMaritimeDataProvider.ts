import type { MaritimeRoute, Port, Vessel } from "@/domain/models";
import {
  LIVE_VESSEL_UNAVAILABLE_MESSAGE,
  type AisFeedStatus,
} from "@/lib/maritime/aisFeed";
import type { MaritimeDataProvider, MaritimeViewportQuery } from "../types";
import { LIVE_PROTOTYPE_STATUS_LABEL } from "../types";

interface VesselsApiResponse {
  vessels?: Vessel[];
  source?: "AISSTREAM" | "none";
  availability?: AisFeedStatus["availability"];
  lastUpdate?: string | null;
  message?: string | null;
  freshCount?: number;
}

interface PortsApiResponse {
  ports: Port[];
}

const UNAVAILABLE_FEED: AisFeedStatus = {
  source: "none",
  availability: "unavailable",
  lastUpdate: null,
};

/**
 * Client provider that polls CargoConnect internal maritime APIs.
 * Does not connect to AISStream. Ingestion stays on the server.
 */
export class LiveAISMaritimeDataProvider implements MaritimeDataProvider {
  readonly id = "live_ais";
  readonly isDemonstrationData = false;
  readonly statusLabel = LIVE_PROTOTYPE_STATUS_LABEL;
  private feed: AisFeedStatus = UNAVAILABLE_FEED;
  private freshCount = 0;

  readFreshCount(): number {
    return this.freshCount;
  }

  constructor(private readonly baseUrl = "") {}

  readFeedStatus(): AisFeedStatus {
    return this.feed;
  }

  async getVessels(options?: MaritimeViewportQuery): Promise<Vessel[]> {
    const qs = buildViewportQuery(options);
    const res = await fetch(`${this.baseUrl}/api/maritime/vessels${qs}`, {
      cache: "no-store",
    });
    if (!res.ok) {
      this.feed = UNAVAILABLE_FEED;
      this.freshCount = 0;
      throw new Error(LIVE_VESSEL_UNAVAILABLE_MESSAGE);
    }
    const data = (await res.json()) as VesselsApiResponse;
    this.feed = {
      source: data.source === "AISSTREAM" ? "AISSTREAM" : "none",
      availability: data.availability ?? "unavailable",
      lastUpdate: data.lastUpdate ?? null,
    };
    this.freshCount = Number.isFinite(data.freshCount) ? Number(data.freshCount) : 0;
    return (data.vessels ?? []).filter(
      (vessel) => vessel.meta?.source === "AISSTREAM",
    );
  }

  async getPorts(options?: MaritimeViewportQuery): Promise<Port[]> {
    const qs = buildViewportQuery(options);
    const res = await fetch(`${this.baseUrl}/api/maritime/ports${qs}`, {
      cache: "no-store",
    });
    if (!res.ok) return [];
    const data = (await res.json()) as PortsApiResponse;
    return data.ports ?? [];
  }

  async getRoutes(): Promise<MaritimeRoute[]> {
    return [];
  }

  async getVesselById(id: string): Promise<Vessel | null> {
    const vessels = await this.getVessels();
    return vessels.find((v) => v.id === id) ?? null;
  }

  async getPortById(id: string): Promise<Port | null> {
    const ports = await this.getPorts();
    return ports.find((p) => p.id === id) ?? null;
  }
}

function buildViewportQuery(options?: MaritimeViewportQuery): string {
  if (!options) return "";
  const params = new URLSearchParams();
  if (
    options.minLon !== undefined &&
    options.minLat !== undefined &&
    options.maxLon !== undefined &&
    options.maxLat !== undefined
  ) {
    params.set(
      "bbox",
      `${options.minLon},${options.minLat},${options.maxLon},${options.maxLat}`,
    );
  }
  if (options.zoom !== undefined) params.set("zoom", String(options.zoom));
  const s = params.toString();
  return s ? `?${s}` : "";
}
