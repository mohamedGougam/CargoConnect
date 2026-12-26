import { describe, expect, it } from "vitest";
import { classifyAisFeed } from "@/lib/maritime/aisFeed";

describe("AIS feed classification", () => {
  const now = Date.parse("2026-12-03T20:43:00.000Z");

  it("treats a missing key as unavailable and not a sample source", () => {
    expect(
      classifyAisFeed({
        canConnect: false,
        connectionState: "disabled",
        lastMessageAt: null,
        now,
      }),
    ).toEqual({
      source: "none",
      availability: "unavailable",
      lastUpdate: null,
    });
  });

  it("marks a fresh connected feed as receiving", () => {
    expect(
      classifyAisFeed({
        canConnect: true,
        connectionState: "connected",
        lastMessageAt: "2026-12-03T20:42:30.000Z",
        now,
      }).availability,
    ).toBe("receiving");
  });

  it("marks a connected feed with an old message as quiet", () => {
    const feed = classifyAisFeed({
      canConnect: true,
      connectionState: "connected",
      lastMessageAt: "2026-12-03T20:20:00.000Z",
      now,
    });
    expect(feed.availability).toBe("quiet");
    expect(feed.source).toBe("AISSTREAM");
    expect(feed.lastUpdate).toBe("2026-12-03T20:20:00.000Z");
  });

  it("marks a dropped socket as disconnected and keeps the last report time", () => {
    const feed = classifyAisFeed({
      canConnect: true,
      connectionState: "disconnected",
      lastMessageAt: "2026-12-03T20:42:30.000Z",
      now,
    });
    expect(feed.availability).toBe("disconnected");
    expect(feed.source).toBe("AISSTREAM");
    expect(feed.lastUpdate).toBe("2026-12-03T20:42:30.000Z");
  });
});
