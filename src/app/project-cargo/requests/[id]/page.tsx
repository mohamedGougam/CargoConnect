"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { CommercialSection, CommercialShell } from "@/components/commercial/CommercialShell";
import { projectCargoFetch } from "@/components/projectCargo/api";

interface Option {
  id: string;
  mode: string;
  found: boolean;
  vesselId: string | null;
  vesselName: string | null;
  direction: string;
  destination: string;
  routeSummary: string;
  plannedPortCalls: { name: string; role: string; source: string }[];
  schedule: { reportedEta: string | null; source: string; freshness: string; note: string };
  suitability: { state: string; evidence: string };
  availability: { state: string; evidence: string };
  carrierConfirmation: { state: string; evidence: string };
  fitExplanation: string;
  uncertainty: string | null;
  freight: {
    status: string;
    currency: string | null;
    assumptions: string;
    timestamp: string | null;
    carrierRoute: { status: string; organizationName: string | null; url: string | null; email: string | null; note: string };
  };
  source: string;
  updatedAt: string | null;
  freshness: string;
}

interface CargoRequest {
  id: string;
  version: number;
  status: string;
  originName: string;
  destinationName: string;
  cargo: {
    description: string;
    weightTons: number | null;
    lengthM: number | null;
    widthM: number | null;
    heightM: number | null;
    liftingOrHandling: string | null;
    customerReference: string | null;
  };
  fieldPolicy: { openDecision: string; expertConfirmationRequired: string[] };
  matchingNote: string;
  options: Option[];
  selectedOptionId: string | null;
  risks: { id: string; title: string; severity: string; evidence: string; humanReviewRequired: boolean; validationStatus: string; ruleId: string }[];
  proposedRiskRules: { id: string; text: string; validationStatus: string }[];
  approvals: { userEmail: string; decision: string; timestamp: string; reviewedVersion: number }[];
  shipmentId: string | null;
  catalogue: { label: string; licensingNote: string };
}

export default function ProjectCargoRequestPage() {
  const params = useParams<{ id: string }>();
  const [request, setRequest] = useState<CargoRequest | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState("Reviewed for the follow-up demo. Not a contractual commitment.");

  const load = useCallback(async () => {
    const data = await projectCargoFetch<{ request: CargoRequest }>(`/api/project-cargo/requests/${params.id}`);
    setRequest(data.request);
  }, [params.id]);

  useEffect(() => {
    void load().catch((err: Error) => setError(err.message));
    void projectCargoFetch<{ role: string | null }>("/api/project-cargo/settings")
      .then((data) => setRole(data.role))
      .catch(() => setRole(null));
  }, [load]);

  async function act(body: Record<string, unknown>) {
    setError(null);
    try {
      const data = await projectCargoFetch<{ request?: CargoRequest; shipment?: { id: string } }>(
        `/api/project-cargo/requests/${params.id}`,
        { method: "POST", body: JSON.stringify(body) },
      );
      if (data.request) setRequest(data.request);
      else await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    }
  }

  if (!request) {
    return (
      <CommercialShell title="Transport request" subtitle="Loading the saved request.">
        {error ? <p className="text-sm text-amber-200">{error}</p> : null}
      </CommercialShell>
    );
  }

  const selected = request.options.find((option) => option.id === request.selectedOptionId) ?? null;
  const mapHref = selected?.vesselId
    ? `/?vessel=${encodeURIComponent(selected.vesselId)}&q=${encodeURIComponent(`${request.originName} to ${request.destinationName}`)}`
    : `/?q=${encodeURIComponent(`${request.originName} to ${request.destinationName}`)}`;

  return (
    <CommercialShell
      title={`${request.originName} → ${request.destinationName}`}
      subtitle={`${request.status} · version ${request.version}. The same selected vessel opens on the map.`}
    >
      <CommercialSection title="Cargo">
        <p className="text-sm text-slate-200">
          {request.cargo.description}
          {request.cargo.weightTons != null ? ` · ${request.cargo.weightTons} t` : ""}
          {request.cargo.liftingOrHandling ? ` · ${request.cargo.liftingOrHandling}` : ""}
        </p>
        <p className="mt-2 text-xs text-slate-400">
          Dimensions {request.cargo.lengthM ?? "—"} × {request.cargo.widthM ?? "—"} × {request.cargo.heightM ?? "—"} m.
          Customer reference {request.cargo.customerReference ?? "restricted or empty"}.
        </p>
        <p className="mt-2 text-xs text-amber-100/80">{request.fieldPolicy.openDecision}</p>
        <p className="mt-1 text-xs text-slate-500">
          Expert confirmation still required: {request.fieldPolicy.expertConfirmationRequired.join(", ")}.
        </p>
      </CommercialSection>

      <CommercialSection title="Comparison">
        <p className="mb-3 text-xs text-slate-400">{request.matchingNote}</p>
        <p className="mb-3 text-xs text-slate-500">{request.catalogue.licensingNote}</p>
        <div className="grid gap-3">
          {request.options.map((option) => (
            <article
              key={option.id}
              className="rounded-xl border border-white/10 p-3"
              style={{ outline: option.id === request.selectedOptionId ? "1px solid rgba(45,212,191,0.7)" : undefined }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-medium text-white">
                  {option.mode.replace("_", " ")} · {option.vesselName ?? "No suitable vessel"}
                </h3>
                {role === "commercial" ? (
                  <button
                    type="button"
                    className="cc-nav-chip"
                    disabled={!option.found || !option.vesselId}
                    onClick={() => void act({ action: "select", optionId: option.id })}
                  >
                    {option.id === request.selectedOptionId ? "Selected" : "Select"}
                  </button>
                ) : (
                  <span className="text-xs text-slate-400">
                    {option.id === request.selectedOptionId ? "Selected" : "Not selected"}
                  </span>
                )}
              </div>
              <p className="mt-2 text-sm text-slate-300">{option.fitExplanation}</p>
              {option.uncertainty ? <p className="mt-1 text-xs text-amber-100/80">{option.uncertainty}</p> : null}
              <dl className="mt-3 grid gap-2 text-xs text-slate-400 sm:grid-cols-2">
                <div>Direction: {option.direction}</div>
                <div>Destination: {option.destination}</div>
                <div>Suitability: {option.suitability.state}</div>
                <div>Availability: {option.availability.state}</div>
                <div>Carrier confirmation: {option.carrierConfirmation.state}</div>
                <div>Freshness: {option.freshness}</div>
                <div className="sm:col-span-2">Route: {option.routeSummary}</div>
                <div className="sm:col-span-2">
                  Port calls: {option.plannedPortCalls.map((call) => `${call.name} (${call.role}, ${call.source})`).join("; ")}
                </div>
                <div>
                  Schedule ETA: {option.schedule.reportedEta ?? "unavailable"} · {option.schedule.freshness}
                </div>
                <div>Schedule source: {option.schedule.source}</div>
                <div className="sm:col-span-2">{option.schedule.note}</div>
                <div>Data source: {option.source}</div>
                <div>Updated: {option.updatedAt ?? "unavailable"}</div>
              </dl>
              <div className="mt-3 text-xs text-slate-300">
                <p>Freight: {option.freight.status}. {option.freight.assumptions}</p>
                <p className="mt-1">
                  Currency {option.freight.currency ?? "unavailable"}. Timestamp {option.freight.timestamp ?? "unavailable"}. Carrier confirmation is required.
                </p>
                {option.freight.carrierRoute.url ? (
                  <a className="mt-1 inline-block text-teal-200" href={option.freight.carrierRoute.url} target="_blank" rel="noreferrer">
                    {option.freight.carrierRoute.organizationName} — verified contact page
                  </a>
                ) : (
                  <p className="mt-1">{option.freight.carrierRoute.note}</p>
                )}
                {option.freight.carrierRoute.email ? (
                  <p>Contact route: {option.freight.carrierRoute.email}</p>
                ) : null}
              </div>
            </article>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {role === "commercial" ? (
            <button type="button" className="cc-nav-chip" onClick={() => void act({ action: "compare" })}>
              Compare again
            </button>
          ) : null}
          <Link href={mapHref} className="cc-nav-chip cc-nav-chip--accent">
            Show selected option on the map
          </Link>
        </div>
      </CommercialSection>

      <CommercialSection title="Pre-contract risks">
        <ul className="space-y-3 text-sm text-slate-300">
          {request.risks.map((risk) => (
            <li key={risk.id}>
              <span className="text-white">{risk.title}</span> · {risk.severity} · {risk.ruleId} · human review required · {risk.validationStatus}
              <p className="text-xs text-slate-400">{risk.evidence}</p>
            </li>
          ))}
        </ul>
        <h3 className="mt-4 text-xs uppercase tracking-wide text-slate-500">Proposed rules awaiting expert validation</h3>
        <ul className="mt-2 space-y-1 text-xs text-slate-400">
          {request.proposedRiskRules.map((rule) => (
            <li key={rule.id}>{rule.id}. {rule.text}</li>
          ))}
        </ul>
      </CommercialSection>

      <CommercialSection title="Human approval">
        <p className="text-sm text-slate-300">
          Approval records the user, decision, time and the version reviewed. It is required before award. Final approval roles remain an open decision. This demo allows only the commercial role.
        </p>
        <textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          className="mt-3 w-full rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-sm text-slate-100"
        />
        {role === "commercial" ? (
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="cc-nav-chip cc-nav-chip--accent" onClick={() => void act({ action: "approve", decision: "approve", note })}>
              Approve this version
            </button>
            <button type="button" className="cc-nav-chip" onClick={() => void act({ action: "approve", decision: "reject", note })}>
              Reject
            </button>
            <button type="button" className="cc-nav-chip" onClick={() => void act({ action: "award" })}>
              Award contract and open shipment
            </button>
          </div>
        ) : (
          <p className="mt-3 text-sm text-slate-400">Approval and award stay with the commercial role.</p>
        )}
        <ul className="mt-3 space-y-1 text-xs text-slate-400">
          {request.approvals.map((approval) => (
            <li key={approval.timestamp}>
              {approval.decision} by {approval.userEmail} at {approval.timestamp}, version {approval.reviewedVersion}
            </li>
          ))}
        </ul>
        {request.shipmentId ? (
          <Link href={`/project-cargo/shipments/${request.shipmentId}`} className="mt-3 inline-block text-sm text-teal-200">
            Open shipment monitoring
          </Link>
        ) : null}
        {error ? <p className="mt-3 text-sm text-amber-200">{error}</p> : null}
      </CommercialSection>
    </CommercialShell>
  );
}
