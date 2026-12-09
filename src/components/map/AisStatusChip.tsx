"use client";

import { formatAisReportedAt } from "@/lib/format";
import {
  LIVE_VESSEL_UNAVAILABLE_MESSAGE,
  type AisFeedStatus,
} from "@/lib/maritime/aisFeed";

interface AisStatusChipProps {
  feed: AisFeedStatus;
  visibleVessels: number;
}

/**
 * Compact AIS provenance for the map. Not a diagnostics panel.
 */
export function AisStatusChip({ feed, visibleVessels }: AisStatusChipProps) {
  const updated = formatAisReportedAt(feed.lastUpdate);
  const line =
    feed.availability === "unavailable"
      ? LIVE_VESSEL_UNAVAILABLE_MESSAGE
      : feed.availability === "quiet"
        ? `AIS connected · no fresh positions${updated ? ` since ${updated}` : ""} · ${visibleVessels} in view`
        : `AIS receiving${updated ? ` · ${updated}` : ""} · ${visibleVessels} in view`;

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
      <span>Development feed</span>
    </div>
  );
}
