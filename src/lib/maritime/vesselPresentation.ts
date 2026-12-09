import type { VesselStatus } from "@/domain/models";

/**
 * Map presentation derived only from the normalized vessel model.
 * A future provider fills the same fields; this module does not read provider messages.
 */
export type VesselMotion = "underway" | "slow" | "anchored" | "moored" | "unknown";

export interface VesselMotionInput {
  status?: VesselStatus;
  /** Knots, already sanitized by the provider adapter. */
  speed?: number;
}

export interface VesselBearingInput {
  heading?: number;
  course?: number;
}

const SLOW_BELOW_KN = 1;

export function classifyVesselMotion(input: VesselMotionInput): VesselMotion {
  if (input.status === "moored") return "moored";
  if (input.status === "at_anchor") return "anchored";

  const speed = reportedSpeed(input.speed);
  if (speed !== undefined && speed < SLOW_BELOW_KN) return "slow";
  if (input.status === "underway") return "underway";
  if (speed !== undefined && speed >= SLOW_BELOW_KN) return "underway";
  return "unknown";
}

export function formatVesselMotion(motion: VesselMotion): string {
  switch (motion) {
    case "underway":
      return "Underway";
    case "slow":
      return "Moving slowly";
    case "anchored":
      return "At anchor";
    case "moored":
      return "Moored";
    case "unknown":
      return "Movement not reported";
  }
}

/** Prefer a reported heading, then course. Missing values are not treated as north. */
export function markerBearing(input: VesselBearingInput): {
  bearing: number;
  oriented: boolean;
} {
  if (isBearing(input.heading)) return { bearing: input.heading, oriented: true };
  if (isBearing(input.course)) return { bearing: input.course, oriented: true };
  return { bearing: 0, oriented: false };
}

export interface VesselMotionPalette {
  underway: string;
  slow: string;
  anchored: string;
  moored: string;
  unknown: string;
}

export function vesselMotionPalette(dayView: boolean): VesselMotionPalette {
  if (dayView) {
    return {
      underway: "#0f766e",
      slow: "#8a7358",
      anchored: "#a16207",
      moored: "#475569",
      unknown: "#64748b",
    };
  }
  return {
    underway: "#5eead4",
    slow: "#d6c4a8",
    anchored: "#e4c56a",
    moored: "#9aabbd",
    unknown: "#94a3b8",
  };
}

/** MapLibre match expression. The fallback is the unknown color. */
export function vesselMotionColorExpression(dayView: boolean): unknown[] {
  const palette = vesselMotionPalette(dayView);
  return [
    "match",
    ["get", "motion"],
    "underway",
    palette.underway,
    "slow",
    palette.slow,
    "anchored",
    palette.anchored,
    "moored",
    palette.moored,
    palette.unknown,
  ];
}

function reportedSpeed(speed: number | undefined): number | undefined {
  if (typeof speed !== "number" || !Number.isFinite(speed) || speed < 0 || speed >= 102.2) {
    return undefined;
  }
  return speed;
}

function isBearing(value: number | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value < 360;
}
