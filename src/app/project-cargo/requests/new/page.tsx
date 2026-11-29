"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CommercialSection, CommercialShell } from "@/components/commercial/CommercialShell";
import { projectCargoFetch } from "@/components/projectCargo/api";

interface PortOption {
  id: string;
  name: string;
  country: string;
}

export default function NewProjectCargoRequestPage() {
  const router = useRouter();
  const [ports, setPorts] = useState<PortOption[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [policy, setPolicy] = useState<string | null>(null);
  const [form, setForm] = useState({
    description: "",
    lengthM: "",
    widthM: "",
    heightM: "",
    weightTons: "",
    liftingOrHandling: "",
    technicalConstraints: "",
    customerReference: "",
    originPortId: "",
    destinationPortId: "",
    requestedDeparture: "",
    requestedArrival: "",
    vesselId: "",
    query: "",
  });

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setForm((prev) => ({
      ...prev,
      originPortId: params.get("origin") ?? prev.originPortId,
      destinationPortId: params.get("destination") ?? prev.destinationPortId,
      vesselId: params.get("vessel") ?? "",
      query: params.get("q") ?? "",
    }));
    void projectCargoFetch<{ ports: PortOption[] }>("/api/project-cargo/catalogue").then((data) => {
      setPorts(data.ports);
    });
    void projectCargoFetch<{ fieldPolicy?: { openDecision?: string } }>("/api/project-cargo/settings")
      .then((data) => setPolicy(data.fieldPolicy?.openDecision ?? null))
      .catch(() => setPolicy(null));
  }, []);

  function set<K extends keyof typeof form>(key: K, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      const saved = await projectCargoFetch<{ request: { id: string } }>("/api/project-cargo/requests", {
        method: "POST",
        body: JSON.stringify({
          description: form.description,
          lengthM: form.lengthM ? Number(form.lengthM) : null,
          widthM: form.widthM ? Number(form.widthM) : null,
          heightM: form.heightM ? Number(form.heightM) : null,
          weightTons: form.weightTons ? Number(form.weightTons) : null,
          liftingOrHandling: form.liftingOrHandling || null,
          technicalConstraints: form.technicalConstraints || null,
          customerReference: form.customerReference || null,
          originPortId: form.originPortId,
          destinationPortId: form.destinationPortId,
          requestedDeparture: form.requestedDeparture || null,
          requestedArrival: form.requestedArrival || null,
        }),
      });
      const compared = await projectCargoFetch<{ request: { id: string } }>(
        `/api/project-cargo/requests/${saved.request.id}`,
        { method: "POST", body: JSON.stringify({ action: "compare" }) },
      );
      const vessel = form.vesselId;
      if (vessel) {
        const detail = await projectCargoFetch<{ request: { options: { id: string; vesselId: string | null }[] } }>(
          `/api/project-cargo/requests/${compared.request.id}`,
        );
        const match = detail.request.options.find((option) => option.vesselId === vessel);
        if (match) {
          await projectCargoFetch(`/api/project-cargo/requests/${compared.request.id}`, {
            method: "POST",
            body: JSON.stringify({ action: "select", optionId: match.id }),
          });
        }
      }
      router.push(`/project-cargo/requests/${compared.request.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the request");
    }
  }

  return (
    <CommercialShell
      title="Save transport request"
      subtitle="Proposed cargo fields are saved with the route. Fields that still need an expert are marked."
    >
      <CommercialSection title="Expert confirmation">
        <p className="text-sm text-slate-300">
          {policy ??
            "Description, weight, origin and destination are the proposed required set. Dimensions, weight and lifting or handling still need expert confirmation."}
        </p>
        {form.query ? <p className="mt-2 text-xs text-slate-400">Map search: {form.query}</p> : null}
      </CommercialSection>
      <form onSubmit={(event) => void submit(event)} className="space-y-4">
        <CommercialSection title="Cargo">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Description (proposed required)" value={form.description} onChange={(value) => set("description", value)} />
            <Field label="Weight, tonnes (proposed required, expert confirm)" value={form.weightTons} onChange={(value) => set("weightTons", value)} />
            <Field label="Length m (expert confirm)" value={form.lengthM} onChange={(value) => set("lengthM", value)} />
            <Field label="Width m (expert confirm)" value={form.widthM} onChange={(value) => set("widthM", value)} />
            <Field label="Height m (expert confirm)" value={form.heightM} onChange={(value) => set("heightM", value)} />
            <Field label="Lifting or handling (expert confirm)" value={form.liftingOrHandling} onChange={(value) => set("liftingOrHandling", value)} />
            <Field label="Technical constraints (expert confirm)" value={form.technicalConstraints} onChange={(value) => set("technicalConstraints", value)} />
            <Field label="Customer reference (commercial)" value={form.customerReference} onChange={(value) => set("customerReference", value)} />
          </div>
        </CommercialSection>
        <CommercialSection title="Route and timing">
          <div className="grid gap-3 sm:grid-cols-2">
            <Select label="Origin" value={form.originPortId} options={ports} onChange={(value) => set("originPortId", value)} />
            <Select label="Destination" value={form.destinationPortId} options={ports} onChange={(value) => set("destinationPortId", value)} />
            <Field label="Requested departure" value={form.requestedDeparture} onChange={(value) => set("requestedDeparture", value)} type="datetime-local" />
            <Field label="Requested arrival" value={form.requestedArrival} onChange={(value) => set("requestedArrival", value)} type="datetime-local" />
          </div>
        </CommercialSection>
        {error ? <p className="text-sm text-amber-200">{error}</p> : null}
        <button type="submit" className="cc-nav-chip cc-nav-chip--accent">
          Save and compare
        </button>
      </form>
    </CommercialShell>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
}) {
  return (
    <label className="block text-sm text-slate-300">
      {label}
      <input
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1 w-full rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-slate-100"
      />
    </label>
  );
}

function Select({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: PortOption[];
  onChange: (value: string) => void;
}) {
  return (
    <label className="block text-sm text-slate-300">
      {label}
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1 w-full rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-slate-100"
      >
        <option value="">Select a port</option>
        {options.map((port) => (
          <option key={port.id} value={port.id}>
            {port.name}, {port.country}
          </option>
        ))}
      </select>
    </label>
  );
}
