"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CommercialSection, CommercialShell } from "@/components/commercial/CommercialShell";
import { projectCargoFetch } from "@/components/projectCargo/api";

interface Account {
  email: string;
  password: string;
  role: string;
}

export default function ProjectCargoHomePage() {
  const [error, setError] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [context, setContext] = useState<{
    role: string | null;
    openDecisions: { topic: string; status: string }[];
    backlog: { id: string; note: string }[];
    settings?: { label?: string; etaThresholdHours?: number; channel?: string };
  } | null>(null);
  const [requests, setRequests] = useState<{ id: string; originName: string; destinationName: string; status: string; shipmentId: string | null }[]>([]);
  const [shipments, setShipments] = useState<{ id: string; baseline: { originName: string; destinationName: string; option: { vesselName: string | null } } }[]>([]);

  async function load() {
    try {
      const ctx = await projectCargoFetch<NonNullable<typeof context>>("/api/project-cargo/settings");
      setContext(ctx);
      const requestList = await projectCargoFetch<{ requests: typeof requests }>("/api/project-cargo/requests");
      setRequests(requestList.requests);
      const shipmentList = await projectCargoFetch<{ shipments: typeof shipments }>("/api/project-cargo/shipments");
      setShipments(shipmentList.shipments);
      setError(null);
    } catch (err) {
      setContext(null);
      setError(err instanceof Error ? err.message : "Sign in required");
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function prepareDemo() {
    try {
      const data = await projectCargoFetch<{ accounts: Account[] }>("/api/project-cargo/demo", {
        method: "POST",
        body: "{}",
      });
      setAccounts(data.accounts);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not prepare demo accounts");
    }
  }

  return (
    <CommercialShell
      title="Project cargo"
      subtitle="Commercial users save a request, compare options and approve. Operations users monitor the awarded shipment."
    >
      <CommercialSection title="Access">
        <p className="text-sm text-slate-300">
          {context?.role
            ? `Signed in as the ${context.role} role.`
            : "Sign in with a commercial or operations account. These demo passwords are provisional."}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className="cc-nav-chip" onClick={() => void prepareDemo()}>
            Prepare demo accounts
          </button>
          <Link href="/auth?next=/project-cargo" className="cc-nav-chip cc-nav-chip--accent">
            Sign in
          </Link>
          <Link href="/project-cargo/requests/new" className="cc-nav-chip">
            New request
          </Link>
          <Link href="/" className="cc-nav-chip">
            Map
          </Link>
        </div>
        {accounts ? (
          <ul className="mt-4 space-y-2 text-sm text-slate-200">
            {accounts.map((account) => (
              <li key={account.email}>
                {account.role}: {account.email} / {account.password}
              </li>
            ))}
          </ul>
        ) : null}
        {error ? <p className="mt-3 text-sm text-amber-200">{error}</p> : null}
      </CommercialSection>

      {context?.settings ? (
        <CommercialSection title="Alert settings">
          <p className="text-sm text-slate-300">{context.settings.label}</p>
          <p className="mt-2 text-sm text-slate-400">
            Channel {context.settings.channel}. ETA threshold {context.settings.etaThresholdHours} hours. Escalation and freshness stay provisional.
          </p>
          {context.role === "commercial" ? (
            <form
              className="mt-3 flex flex-wrap items-end gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                const form = new FormData(event.currentTarget);
                void projectCargoFetch("/api/project-cargo/settings", {
                  method: "PATCH",
                  body: JSON.stringify({
                    etaThresholdHours: Number(form.get("etaThresholdHours")),
                    recipientEmails: String(form.get("recipientEmails") ?? "")
                      .split(",")
                      .map((email) => email.trim())
                      .filter(Boolean),
                  }),
                }).then(() => load()).catch((err: Error) => setError(err.message));
              }}
            >
              <label className="text-xs text-slate-400">
                ETA threshold hours
                <input
                  name="etaThresholdHours"
                  type="number"
                  min={1}
                  defaultValue={context.settings.etaThresholdHours}
                  className="mt-1 block w-28 rounded-lg border border-white/10 bg-black/20 px-2 py-1 text-sm text-slate-100"
                />
              </label>
              <label className="text-xs text-slate-400">
                Recipient emails
                <input
                  name="recipientEmails"
                  defaultValue="commercial.demo@cargoconnect.local, operations.demo@cargoconnect.local"
                  className="mt-1 block w-80 rounded-lg border border-white/10 bg-black/20 px-2 py-1 text-sm text-slate-100"
                />
              </label>
              <button type="submit" className="cc-nav-chip">
                Save provisional settings
              </button>
            </form>
          ) : null}
        </CommercialSection>
      ) : null}

      <CommercialSection title="Requests">
        {requests.length === 0 ? (
          <p className="text-sm text-slate-400">No saved requests for this role.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {requests.map((request) => (
              <li key={request.id}>
                <Link href={`/project-cargo/requests/${request.id}`} className="text-teal-200">
                  {request.originName} → {request.destinationName}
                </Link>
                <span className="text-slate-400"> · {request.status}</span>
              </li>
            ))}
          </ul>
        )}
      </CommercialSection>

      <CommercialSection title="Shipments">
        {shipments.length === 0 ? (
          <p className="text-sm text-slate-400">No awarded shipments yet.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {shipments.map((shipment) => (
              <li key={shipment.id}>
                <Link href={`/project-cargo/shipments/${shipment.id}`} className="text-teal-200">
                  {shipment.baseline.option.vesselName ?? "Vessel unavailable"} · {shipment.baseline.originName} → {shipment.baseline.destinationName}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CommercialSection>

      {context ? (
        <CommercialSection title="Open decisions and backlog">
          <ul className="space-y-3 text-sm text-slate-300">
            {context.openDecisions.map((item) => (
              <li key={item.topic}>
                <span className="text-slate-100">{item.topic}.</span> {item.status}
              </li>
            ))}
            {context.backlog.map((item) => (
              <li key={item.id}>
                <span className="text-slate-100">{item.id}.</span> {item.note}
              </li>
            ))}
          </ul>
        </CommercialSection>
      ) : null}
    </CommercialShell>
  );
}
