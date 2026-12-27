"use client";

import type { Port, Vessel } from "@/domain/models";
import {
  formatAisReportedAt,
  formatCoordinate,
  formatEta,
  formatVesselStatus,
  formatVesselType,
} from "@/lib/format";
import {
  classifyVesselMotion,
  formatVesselMotion,
} from "@/lib/maritime/vesselPresentation";
import { DetailDrawer, DetailField, DetailSection } from "@/components/ui/DetailDrawer";
import { CommercialDrawerActions } from "@/components/commercial/CommercialDrawerActions";

interface VesselRouteContext {
  originName: string;
  destinationName: string;
  isRelevant: boolean;
}

interface VesselDetailPanelProps {
  vessel: Vessel | null;
  origin?: Port;
  destination?: Port;
  open: boolean;
  onClose: () => void;
  /** Present when a corridor search is active — no commercial claims. */
  routeContext?: VesselRouteContext | null;
  hasActiveSearch?: boolean;
  onCheckPrice?: () => void;
  onMakeReservation?: () => void;
  projectCargoHref?: string;
}

export function VesselDetailPanel({
  vessel,
  origin,
  destination,
  open,
  onClose,
  routeContext = null,
  hasActiveSearch = false,
  onCheckPrice,
  onMakeReservation,
  projectCargoHref,
}: VesselDetailPanelProps) {
  if (!vessel) {
    return (
      <DetailDrawer open={false} kind="vessel" title="" onClose={onClose}>
        {null}
      </DetailDrawer>
    );
  }

  const specs = vessel.specifications;
  const cargo = vessel.cargo;

  return (
    <DetailDrawer
      open={open}
      kind="vessel"
      title={vessel.name}
      subtitle={`${formatVesselType(vessel.type)} · ${vessel.cargoCategory}`}
      status={formatVesselStatus(vessel.status)}
      onClose={onClose}
    >
      {routeContext ? (
        <DetailSection title="Route context">
          <DetailField label="Origin" value={routeContext.originName} />
          <DetailField label="Destination" value={routeContext.destinationName} />
          <DetailField
            label="Search"
            value={
              routeContext.isRelevant
                ? "Corridor-relevant vessel"
                : "Visible while search is active"
            }
          />
          <p
            className="mt-1 text-[10px] leading-relaxed"
            style={{ color: "var(--cc-muted, #94a3b8)" }}
          >
            Corridor relevance only — commercial availability not confirmed.
          </p>
        </DetailSection>
      ) : null}

      <DetailSection title="Voyage">
        <DetailField label="Origin" value={origin?.name} fallback="Not available" />
        <DetailField
          label="Destination"
          value={
            destination?.name
              ? destination.name
              : vessel.destinationRaw
                ? `${vessel.destinationRaw} (AIS text)`
                : undefined
          }
          fallback="Not available"
        />
        <DetailField label="ETA" value={formatEta(vessel.eta)} fallback="Not available" />
        <DetailField
          label="Nav status"
          value={vessel.navStatus}
          fallback="Not available"
        />
        <DetailField label="Status" value={formatVesselStatus(vessel.status)} />
        <DetailField
          label="Movement"
          value={formatVesselMotion(classifyVesselMotion(vessel))}
        />
      </DetailSection>

      <DetailSection title="Position">
        <DetailField
          label="Last AIS report"
          value={
            vessel.meta?.source === "AISSTREAM"
              ? formatAisReportedAt(vessel.meta.sourceTimestamp)
              : undefined
          }
          fallback="Not available"
        />
        <DetailField
          label="Reported position"
          value={
            vessel.meta?.freshness === "live"
              ? "Current reported position"
              : vessel.meta?.freshness === "stale"
                ? "Last known position"
                : vessel.meta?.source === "AISSTREAM"
                  ? "Stale last known position"
                  : undefined
          }
          fallback="Not available"
        />
        <DetailField
          label="Coordinates"
          value={formatCoordinate(vessel.position.latitude, vessel.position.longitude)}
        />
        <DetailField
          label="Speed"
          value={vessel.speed !== undefined ? `${vessel.speed.toFixed(1)} kn` : undefined}
          fallback="Not available"
        />
        <DetailField
          label="Course"
          value={
            vessel.course !== undefined ? `${Math.round(vessel.course)}°` : undefined
          }
          fallback="Not available"
        />
        <DetailField
          label="Heading"
          value={
            vessel.heading !== undefined ? `${Math.round(vessel.heading)}°` : undefined
          }
          fallback="Not reported"
        />
      </DetailSection>

      <DetailSection title="Specifications">
        <DetailField label="IMO" value={vessel.imo} />
        <DetailField label="MMSI" value={vessel.mmsi} />
        <DetailField label="Flag" value={vessel.flag} />
        <DetailField
          label="Length"
          value={specs?.lengthMeters ? `${specs.lengthMeters} m` : undefined}
        />
        <DetailField
          label="Beam"
          value={specs?.beamMeters ? `${specs.beamMeters} m` : undefined}
        />
        <DetailField
          label="Draft"
          value={specs?.draftMeters ? `${specs.draftMeters} m` : undefined}
        />
        <DetailField
          label="DWT"
          value={
            specs?.deadweightTons
              ? `${specs.deadweightTons.toLocaleString()} t`
              : undefined
          }
        />
        <DetailField
          label="Gross tonnage"
          value={specs?.grossTonnage ? specs.grossTonnage.toLocaleString() : undefined}
        />
        <DetailField label="Built" value={specs?.yearBuilt} />
      </DetailSection>

      <DetailSection title="Cargo">
        <DetailField label="Category" value={vessel.cargoCategory} />
        <DetailField label="Current cargo" value={cargo?.currentCargoDescription} />
        <DetailField
          label="Capacity"
          value={
            cargo?.capacityTons
              ? `${cargo.capacityTons.toLocaleString()} t`
              : cargo?.capacityTeu
                ? `${cargo.capacityTeu.toLocaleString()} TEU`
                : undefined
          }
          fallback="Not available"
        />
        <DetailField
          label="Available capacity"
          value={
            cargo?.availableCapacityTons !== undefined
              ? `${cargo.availableCapacityTons.toLocaleString()} t`
              : undefined
          }
        />
      </DetailSection>

      {projectCargoHref ? (
        <DetailSection title="Project cargo">
          <a
            href={projectCargoHref}
            className="text-[12px] underline-offset-2 hover:underline"
            style={{ color: "var(--cc-section-label, #5eead4)" }}
          >
            Use this vessel in a project-cargo request
          </a>
        </DetailSection>
      ) : null}

      {onCheckPrice && onMakeReservation ? (
        <CommercialDrawerActions
          hasActiveSearch={hasActiveSearch}
          onCheckPrice={onCheckPrice}
          onMakeReservation={onMakeReservation}
        />
      ) : null}
    </DetailDrawer>
  );
}
