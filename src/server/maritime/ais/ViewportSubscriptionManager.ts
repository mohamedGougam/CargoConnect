/**
 * Server-side viewport → AISStream subscription manager.
 * Debounces map viewports, merges with seed regions, updates one WebSocket.
 */

import type { BoundingBox } from "../config";
import {
  aisBoxesEqual,
  boundsToAisBoxes,
  parseLngLatBounds,
  quantizeBounds,
  subscriptionBoundsForZoom,
  type AisBoundingBox,
  type LngLatBounds,
} from "../geo/bbox";
import { seedAisBoxes } from "../geo/regions";

const DEBOUNCE_MS = 750;
/** AISStream closes the socket if subscriptions are replaced faster than once a second. */
const MIN_SUBSCRIPTION_INTERVAL_MS = 1_200;
const MAX_ACTIVE_BOXES = 12;
/** How long a viewer's area stays subscribed after their last poll. */
const VIEWPORT_TTL_MS = 90_000;
const MAX_VIEWPORT_SLOTS = 8;

export interface ViewportInterest {
  west: number;
  south: number;
  east: number;
  north: number;
  zoom: number;
}

export interface SubscriptionManagerDiagnostics {
  activeBoxes: AisBoundingBox[];
  seedBoxes: number;
  viewportBoxes: number;
  lastViewport: LngLatBounds | null;
  lastZoom: number | null;
  subscriptionUpdates: number;
  lastUpdateAt: string | null;
  pending: boolean;
}

type ApplyBoxesFn = (boxes: BoundingBox[]) => void;

export class ViewportSubscriptionManager {
  private seedBoxes: AisBoundingBox[];
  private viewportBoxes: AisBoundingBox[] = [];
  private activeBoxes: AisBoundingBox[] = [];
  private lastViewport: LngLatBounds | null = null;
  private lastZoom: number | null = null;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private sendTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingInterests: ViewportInterest[] = [];
  private recentViewports = new Map<string, { boxes: AisBoundingBox[]; at: number }>();
  private subscriptionUpdates = 0;
  private lastUpdateAt: string | null = null;
  private lastSentAt = 0;
  private applyBoxes: ApplyBoxesFn | null = null;

  constructor(seed: AisBoundingBox[] = seedAisBoxes()) {
    this.seedBoxes = seed.length > 0 ? seed : seedAisBoxes();
    this.activeBoxes = dedupeBoxes([...this.seedBoxes]);
  }

  setApplyHandler(fn: ApplyBoxesFn): void {
    this.applyBoxes = fn;
  }

  getActiveBoxes(): BoundingBox[] {
    return this.activeBoxes;
  }

  /** Immediate seed subscription (process start). */
  bootstrap(): BoundingBox[] {
    this.flush(true);
    return this.activeBoxes;
  }

  /**
   * Register a browser viewport interest. Debounced; tiny pans ignored via quantize.
   */
  registerViewport(interest: ViewportInterest): void {
    const parsed = parseLngLatBounds(interest);
    if (!parsed) return;
    const zoom = Number.isFinite(interest.zoom) ? interest.zoom : 5;
    this.pendingInterests.push({
      west: parsed.west,
      south: parsed.south,
      east: parsed.east,
      north: parsed.north,
      zoom,
    });
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null;
      this.flush(false);
    }, DEBOUNCE_MS);
  }

  /** Test helper — apply pending immediately. */
  flushNow(): void {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    this.flush(false);
  }

  getDiagnostics(): SubscriptionManagerDiagnostics {
    return {
      activeBoxes: this.activeBoxes,
      seedBoxes: this.seedBoxes.length,
      viewportBoxes: this.viewportBoxes.length,
      lastViewport: this.lastViewport,
      lastZoom: this.lastZoom,
      subscriptionUpdates: this.subscriptionUpdates,
      lastUpdateAt: this.lastUpdateAt,
      pending: this.pendingInterests.length > 0 || Boolean(this.debounceTimer || this.sendTimer),
    };
  }

  private flush(force: boolean): void {
    const now = Date.now();
    const incoming = this.pendingInterests.splice(0);

    for (const interest of incoming) {
      const q = quantizeBounds(
        {
          west: interest.west,
          south: interest.south,
          east: interest.east,
          north: interest.north,
        },
        0.25,
      );
      const key = `${q.west},${q.south},${q.east},${q.north}`;
      this.lastViewport = q;
      this.lastZoom = interest.zoom;
      this.recentViewports.set(key, {
        boxes: boundsToAisBoxes(subscriptionBoundsForZoom(q, interest.zoom)),
        at: now,
      });
    }

    for (const [key, slot] of this.recentViewports) {
      if (now - slot.at > VIEWPORT_TTL_MS) this.recentViewports.delete(key);
    }

    const newestFirst = Array.from(this.recentViewports.entries()).sort(
      (a, b) => b[1].at - a[1].at,
    );
    const kept = newestFirst.slice(0, MAX_VIEWPORT_SLOTS);
    if (newestFirst.length > MAX_VIEWPORT_SLOTS) {
      for (const [key] of newestFirst.slice(MAX_VIEWPORT_SLOTS)) {
        this.recentViewports.delete(key);
      }
    }

    this.viewportBoxes = kept.flatMap(([, slot]) => slot.boxes);

    const merged = dedupeBoxes([
      ...this.seedBoxes,
      ...this.viewportBoxes,
    ]).slice(0, MAX_ACTIVE_BOXES);

    if (!force && aisBoxesEqual(merged, this.activeBoxes)) return;

    this.activeBoxes = merged;
    this.subscriptionUpdates += 1;
    this.lastUpdateAt = new Date().toISOString();
    this.sendSubscription(force);
  }

  /**
   * AISStream replaces the whole subscription and allows one update per second.
   * Record every viewer immediately, and send the combined boxes on that cadence.
   */
  private sendSubscription(force: boolean): void {
    const now = Date.now();
    const wait = MIN_SUBSCRIPTION_INTERVAL_MS - (now - this.lastSentAt);
    if (!force && this.lastSentAt > 0 && wait > 0) {
      if (!this.sendTimer) {
        this.sendTimer = setTimeout(() => {
          this.sendTimer = null;
          this.lastSentAt = Date.now();
          this.applyBoxes?.(this.activeBoxes);
        }, wait);
      }
      return;
    }
    if (this.sendTimer) {
      clearTimeout(this.sendTimer);
      this.sendTimer = null;
    }
    this.lastSentAt = now;
    this.applyBoxes?.(this.activeBoxes);
  }
}

function dedupeBoxes(boxes: AisBoundingBox[]): AisBoundingBox[] {
  const seen = new Set<string>();
  const out: AisBoundingBox[] = [];
  for (const box of boxes) {
    const key = `${box.sw[0].toFixed(3)},${box.sw[1].toFixed(3)},${box.ne[0].toFixed(3)},${box.ne[1].toFixed(3)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(box);
  }
  return out;
}

const globalForMgr = globalThis as unknown as {
  __ccViewportSubMgr?: ViewportSubscriptionManager;
};

export function getViewportSubscriptionManager(): ViewportSubscriptionManager {
  if (!globalForMgr.__ccViewportSubMgr) {
    globalForMgr.__ccViewportSubMgr = new ViewportSubscriptionManager();
  }
  return globalForMgr.__ccViewportSubMgr;
}

/** Test helper */
export function resetViewportSubscriptionManagerForTests(): void {
  globalForMgr.__ccViewportSubMgr = undefined;
}
