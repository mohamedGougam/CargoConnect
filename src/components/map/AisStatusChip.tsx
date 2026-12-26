"use client";

import { formatAisReportedAt } from "@/lib/format";
import {
  LIVE_VESSEL_UNAVAILABLE_MESSAGE,
  type AisFeedStatus,
} from "@/lib/maritime/aisFeed";

interface AisStatusChipProps {
  feed: AisFeedStatus;
  visibleVessels: number;
  demonstration?: boolean;
}

function liveStatusLine(
  feed: AisFeedStatus,
  visibleVessels: number,
): string {
  const updated = formatAisReportedAt(feed.lastUpdate);
  const staleNote =
    visibleVessels > 0 ? " · last known positions" : "";

  if (feed.availability === "unavailable") {
    return LIVE_VESSEL_UNAVAILABLE_MESSAGE;
  }
  if (feed.availability === "connecting") {
    return `AISStream connecting${updated ? ` · last report ${updated}` : ""}`;
  }
  if (feed.availability === "disconnected") {
    return `AISStream disconnected${updated ? ` · last report ${updated}` : ""}${staleNote} · ${visibleVessels} in view`;
  }
  if (feed.availability === "quiet") {
    return `AISStream connected · no fresh positions${updated ? ` since ${updated}` : ""}${staleNote} · ${visibleVessels} in view`;
  }
  return `AISStream${updated ? ` · latest report ${updated}` : ""} · ${visibleVessels} in view`;
}

/**
 * Compact AIS provenance for the map. Not a diagnostics panel.
 */
export function AisStatusChip({
  feed,
  visibleVessels,
  demonstration = false,
}: AisStatusChipProps) {
  const line = demonstration
    ? `Demonstration data · not live AIS · ${visibleVessels} sample vessels`
    : liveStatusLine(feed, visibleVessels);

  return (
    <div
      className="max-w-[min(28rem,calc(100vw-8rem))] rounded-full border px-2.5 py-1 text-[10px] leading-snug tracking-wide backdrop-blur-md"
      style={{
        borderColor: "var(--cc-chrome-border, rgba(255,255,255,0.12))",
        background: "var(--cc-glass, rgba(8,16,28,0.72))",
        color: "var(--cc-muted, #94a3b8)",
      }}
    >
      <span style={{ color: "var(--cc-title, #e8eef5)" }}>{line}</span>
      <span className="mx-1.5 opacity-40" aria-hidden>
        ·
      </span>
      <span>{demonstration ? "Sample catalogue" : "AISStream"}</span>
    </div>
  );
}
