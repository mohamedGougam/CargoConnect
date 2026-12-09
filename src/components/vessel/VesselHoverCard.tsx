"use client";

import type { Port, Vessel } from "@/domain/models";
import {
  formatEta,
  formatPortType,
  formatVesselType,
} from "@/lib/format";
import {
  classifyVesselMotion,
  formatVesselMotion,
} from "@/lib/maritime/vesselPresentation";
import { GlassPanel } from "@/components/ui/GlassPanel";

interface HoverCardProps {
  x: number;
  y: number;
}

interface VesselHoverCardProps extends HoverCardProps {
  vessel: Vessel;
  originName?: string;
  destinationName?: string;
}

export function VesselHoverCard({
  vessel,
  destinationName,
  x,
  y,
}: VesselHoverCardProps) {
  return (
    <div
      className="pointer-events-none absolute z-40 w-64 -translate-x-1/2 -translate-y-[110%]"
      style={{ left: x, top: y }}
    >
      <GlassPanel className="px-3.5 py-3">
        <p
          className="text-[10px] font-semibold tracking-[0.16em] uppercase"
          style={{ color: "var(--cc-section-label, #5eead4)" }}
        >
          Vessel
        </p>
        <h3 className="mt-0.5 font-[family-name:var(--font-fraunces)] text-lg">
          {vessel.name}
        </h3>
        <dl className="mt-2 space-y-1 text-xs">
          <HoverRow label="Type" value={formatVesselType(vessel.type)} />
          <HoverRow
            label="Movement"
            value={formatVesselMotion(classifyVesselMotion(vessel))}
          />
          {vessel.navStatus ? (
            <HoverRow label="Nav status" value={vessel.navStatus} />
          ) : null}
          {vessel.destinationRaw ? (
            <HoverRow label="AIS destination" value={vessel.destinationRaw} />
          ) : destinationName ? (
            <HoverRow label="Destination" value={destinationName} />
          ) : null}
          {vessel.eta ? <HoverRow label="ETA" value={formatEta(vessel.eta)} /> : null}
          {vessel.speed != null ? (
            <HoverRow label="Speed" value={`${vessel.speed.toFixed(1)} kn`} />
          ) : null}
        </dl>
      </GlassPanel>
    </div>
  );
}

interface PortHoverCardProps extends HoverCardProps {
  port: Port;
}

export function PortHoverCard({ port, x, y }: PortHoverCardProps) {
  return (
    <div
      className="pointer-events-none absolute z-40 w-60 -translate-x-1/2 -translate-y-[110%]"
      style={{ left: x, top: y }}
    >
      <GlassPanel className="px-3.5 py-3">
        <p
          className="text-[10px] font-semibold tracking-[0.16em] uppercase"
          style={{ color: "var(--cc-section-label, #5eead4)" }}
        >
          Port
        </p>
        <h3 className="mt-0.5 font-[family-name:var(--font-fraunces)] text-lg">
          {port.name}
        </h3>
        <dl className="mt-2 space-y-1 text-xs">
          <HoverRow label="Location" value={port.locationLabel} />
          <HoverRow label="Country" value={port.country} />
          <HoverRow label="Type" value={formatPortType(port.type)} />
        </dl>
      </GlassPanel>
    </div>
  );
}

function HoverRow({ label, value }: { label: string; value?: string }) {
  if (!value) return null;
  return (
    <div className="flex justify-between gap-3">
      <dt style={{ color: "var(--cc-muted, #94a3b8)" }}>{label}</dt>
      <dd className="text-right">{value}</dd>
    </div>
  );
}
