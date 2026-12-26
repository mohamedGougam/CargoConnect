import type { MaritimeRoute, Port, Vessel } from "@/domain/models";
import type { AisFeedStatus } from "@/lib/maritime/aisFeed";
import type { MaritimeDataProvider, MaritimeViewportQuery } from "../types";
import { COMPOSITE_STATUS_LABEL } from "../types";
import { LiveAISMaritimeDataProvider } from "../live/LiveAISMaritimeDataProvider";

/**
 * Live AIS vessels and the published port catalogue.
 * An AIS outage leaves the map empty of vessels. It does not substitute sample ships.
 */
export class CompositeMaritimeDataProvider implements MaritimeDataProvider {
  readonly id = "composite";
  readonly isDemonstrationData = false;
  readonly statusLabel = COMPOSITE_STATUS_LABEL;

  private readonly live = new LiveAISMaritimeDataProvider();

  readFeedStatus(): AisFeedStatus {
    return this.live.readFeedStatus();
  }

  readFreshCount(): number {
    return this.live.readFreshCount();
  }

  async getVessels(options?: MaritimeViewportQuery): Promise<Vessel[]> {
    return this.live.getVessels(options);
  }

  async getPorts(options?: MaritimeViewportQuery): Promise<Port[]> {
    try {
      return await this.live.getPorts(options);
    } catch {
      return [];
    }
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
