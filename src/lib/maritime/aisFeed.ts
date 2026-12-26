import type { AisFeedConnectionState } from "@/domain/models";

/** Shown when CargoConnect has no live AIS positions to display. */
export const LIVE_VESSEL_UNAVAILABLE_MESSAGE =
  "Live vessel data is temporarily unavailable.";

/** A connected feed with no new position message for this long is quiet. */
export const AIS_QUIET_AFTER_MS = 2 * 60 * 1000;

export type AisAvailability =
  | "receiving"
  | "quiet"
  | "disconnected"
  | "connecting"
  | "unavailable";

export interface AisFeedStatus {
  source: "AISSTREAM" | "none";
  availability: AisAvailability;
  lastUpdate: string | null;
}

export function classifyAisFeed(input: {
  canConnect: boolean;
  connectionState: AisFeedConnectionState;
  lastMessageAt: string | null;
  now?: number;
}): AisFeedStatus {
  if (!input.canConnect) {
    return { source: "none", availability: "unavailable", lastUpdate: null };
  }

  const now = input.now ?? Date.now();
  const last = input.lastMessageAt;
  const age = last ? now - Date.parse(last) : Number.POSITIVE_INFINITY;
  const fresh = Number.isFinite(age) && age >= 0 && age <= AIS_QUIET_AFTER_MS;
  const connected = input.connectionState === "connected";

  if (connected && fresh) {
    return {
      source: "AISSTREAM",
      availability: "receiving",
      lastUpdate: last,
    };
  }

  if (connected) {
    return {
      source: "AISSTREAM",
      availability: "quiet",
      lastUpdate: last,
    };
  }

  if (
    input.connectionState === "connecting" ||
    input.connectionState === "idle"
  ) {
    return {
      source: "AISSTREAM",
      availability: "connecting",
      lastUpdate: last,
    };
  }

  if (
    input.connectionState === "disconnected" ||
    input.connectionState === "reconnecting" ||
    input.connectionState === "error"
  ) {
    return {
      source: last ? "AISSTREAM" : "none",
      availability: "disconnected",
      lastUpdate: last,
    };
  }

  return {
    source: "AISSTREAM",
    availability: "unavailable",
    lastUpdate: last,
  };
}
