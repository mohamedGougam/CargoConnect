"use client";

import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { CommercialSection, CommercialShell } from "@/components/commercial/CommercialShell";
import { projectCargoFetch } from "@/components/projectCargo/api";

interface ShipmentView {
  shipment: {
    id: string;
    identifierNote: string;
    awardedAt: string;
    baseline: {
      originName: string;
      destinationName: string;
      agreedAt: string;
      option: {
        vesselName: string | null;
        routeSummary: string;
        destination: string;
        schedule: { reportedEta: string | null };
        plannedPortCalls: { name: string; role: string }[];
        source: string;
        freshness: string;
      };
    };
    snapshot: {
      position: { latitude: number; longitude: number } | null;
      positionTimestamp: string | null;
      positionSource: string | null;
      positionFreshness: string;
      routeLabel: string | null;
      destination: string | null;
      nextPort: string | null;
      eta: string | null;
      portCalls: string[];
      updatedAt: string | null;
      source: string | null;
      freshness: string;
      uncertain: boolean;
    };
  };
  alerts: { id: string; summary: string; createdAt: string; kind: string; provisionalSettings: boolean }[];
}

export default function ProjectCargoShipmentPage() {
  const params = useParams<{ id: string }>();
  const [view, setView] = useState<ShipmentView | null>(null);
  const [history, setHistory] = useState<{ at: string; kind: string; summary: string; source: string }[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [eventId, setEventId] = useState(() => `replay-eta-${Date.now()}`);

  const load = useCallback(async () => {
    const data = await projectCargoFetch<ShipmentView>(`/api/project-cargo/shipments/${params.id}`);
    setView(data);
    const exported = await fetch(`/api/project-cargo/shipments/${params.id}/history?format=json`);
    if (exported.ok) {
      const body = (await exported.json()) as { entries: typeof history };
      setHistory(body.entries);
    }
  }, [params.id]);

  useEffect(() => {
    void load().catch((err: Error) => setError(err.message));
  }, [load]);

  async function replay(event: Record<string, unknown>, reuseId = false) {
    setError(null);
    const id = reuseId ? eventId : `replay-${Date.now()}`;
    if (!reuseId) setEventId(id);
    try {
      const result = await projectCargoFetch<{ duplicate: boolean; alerts: { summary: string }[] }>(
        `/api/project-cargo/shipments/${params.id}`,
        {
          method: "POST",
          body: JSON.stringify({
            action: "replay",
            event: {
              eventId: id,
              source: "demo_replay",
              label: "Labelled demo replay — not a live provider event",
              observedAt: new Date().toISOString(),
              ...event,
            },
          }),
        },
      );
      setMessage(
        result.duplicate
          ? "Duplicate event suppressed. No second alert was created."
          : `Replay applied. Alerts: ${result.alerts.map((alert) => alert.summary).join(" ") || "none"}.`,
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Replay failed");
    }
  }

  if (!view) {
    return (
      <CommercialShell title="Shipment" subtitle="Loading the awarded movement.">
        {error ? <p className="text-sm text-amber-200">{error}</p> : null}
      </CommercialShell>
    );
  }

  const { shipment, alerts } = view;
  const snap = shipment.snapshot;
  const baselineEta = shipment.baseline.option.schedule.reportedEta;

  return (
    <CommercialShell
      title={shipment.baseline.option.vesselName ?? "Awarded shipment"}
      subtitle={`${shipment.baseline.originName} → ${shipment.baseline.destinationName}. ${shipment.identifierNote}`}
    >
      <CommercialSection title="Agreed plan">
        <p className="text-sm text-slate-300">
          Awarded {shipment.awardedAt}. Baseline route: {shipment.baseline.option.routeSummary}
        </p>
        <p className="mt-2 text-xs text-slate-400">
          Baseline ETA {baselineEta ?? "unavailable"}. Source {shipment.baseline.option.source}. Freshness {shipment.baseline.option.freshness}.
        </p>
        <p className="mt-1 text-xs text-slate-400">
          Planned calls: {shipment.baseline.option.plannedPortCalls.map((call) => `${call.name} (${call.role})`).join("; ")}
        </p>
      </CommercialSection>

      <CommercialSection title="Latest monitoring">
        <dl className="grid gap-2 text-sm text-slate-300 sm:grid-cols-2">
          <div>Position: {snap.position ? `${snap.position.latitude.toFixed(3)}, ${snap.position.longitude.toFixed(3)}` : "unavailable"}</div>
          <div>Position time: {snap.positionTimestamp ?? "unavailable"}</div>
          <div>Position source: {snap.positionSource ?? "unavailable"}</div>
          <div>Position freshness: {snap.positionFreshness}</div>
          <div>Route: {snap.routeLabel ?? "unavailable"}</div>
          <div>Destination: {snap.destination ?? "unavailable"}</div>
          <div>Next port: {snap.nextPort ?? "unavailable"}</div>
          <div>Latest ETA: {snap.eta ?? "unavailable"}</div>
          <div>Updated: {snap.updatedAt ?? "unavailable"}</div>
          <div>Source: {snap.source ?? "unavailable"}</div>
          <div>Freshness: {snap.freshness}{snap.uncertain ? " · uncertain" : ""}</div>
          <div className="sm:col-span-2">Port calls: {snap.portCalls.join("; ") || "unavailable"}</div>
        </dl>
        <p className="mt-3 text-xs text-slate-500">
          REQ-015 position refresh and REQ-016 carrier messaging stay in the backlog. Weather is unavailable unless a labelled replay is used.
        </p>
      </CommercialSection>

      <CommercialSection title="Labelled replay">
        <p className="text-sm text-slate-300">
          These events go through the same monitoring workflow and are stored as demo replay, not as live AIS.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            className="cc-nav-chip cc-nav-chip--accent"
            onClick={() => {
              const eta = new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString();
              void replay({
                kind: "update",
                eta,
                position: { latitude: 36.1, longitude: 14.2 },
                nextPort: shipment.baseline.destinationName,
              });
            }}
          >
            Replay material ETA change
          </button>
          <button type="button" className="cc-nav-chip" onClick={() => void replay({}, true)}>
            Send the same event again
          </button>
          <button
            type="button"
            className="cc-nav-chip"
            onClick={() =>
              void replay({
                kind: "port_arrival",
                nextPort: shipment.baseline.destinationName,
                destination: shipment.baseline.destinationName,
              })
            }
          >
            Replay port arrival
          </button>
          <button
            type="button"
            className="cc-nav-chip"
            onClick={() =>
              void replay({
                kind: "weather",
                weatherSummary: "Gale warning on the reported route. Live weather feed is not connected.",
              })
            }
          >
            Replay weather disruption
          </button>
        </div>
        {message ? <p className="mt-3 text-sm text-teal-100">{message}</p> : null}
        {error ? <p className="mt-3 text-sm text-amber-200">{error}</p> : null}
      </CommercialSection>

      <CommercialSection title="Alerts">
        {alerts.length === 0 ? (
          <p className="text-sm text-slate-400">No alerts yet. Settings are provisional.</p>
        ) : (
          <ul className="space-y-2 text-sm text-slate-300">
            {alerts.map((alert) => (
              <li key={alert.id}>
                {alert.kind} · {alert.createdAt} · {alert.provisionalSettings ? "provisional settings" : ""}
                <p className="text-xs text-slate-400">{alert.summary}</p>
              </li>
            ))}
          </ul>
        )}
      </CommercialSection>

      <CommercialSection title="History">
        <div className="mb-3 flex gap-2">
          <a className="cc-nav-chip" href={`/api/project-cargo/shipments/${shipment.id}/history?format=json`}>
            Export JSON
          </a>
          <a className="cc-nav-chip" href={`/api/project-cargo/shipments/${shipment.id}/history?format=csv`}>
            Export CSV
          </a>
        </div>
        <ol className="space-y-2 text-sm text-slate-300">
          {history.map((entry, index) => (
            <li key={`${entry.at}-${index}`}>
              {entry.at} · {entry.kind} · {entry.source}
              <p className="text-xs text-slate-400">{entry.summary}</p>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-xs text-slate-500">Retention period is an open decision. This is the current demo record.</p>
      </CommercialSection>
    </CommercialShell>
  );
}
