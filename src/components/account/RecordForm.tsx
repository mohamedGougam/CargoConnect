"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { CATEGORY_LABEL, kindDef } from "@/domain/account/catalogue";
import { buildPublicListing } from "@/domain/account/publish";
import type { AccountEnquiry, AccountRecord, AccountType } from "@/domain/account/types";
import { sendJson } from "./api";
import { Panel } from "./shell";

function initialFields(kind: AccountRecord["kind"], record?: AccountRecord): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const field of kindDef(kind).fields) {
    fields[field.key] = record?.fields[field.key] ?? "";
  }
  return fields;
}

export function RecordForm({
  accountType,
  publisherName,
  kind,
  record,
  enquiries = [],
}: {
  accountType: AccountType;
  publisherName: string;
  kind: AccountRecord["kind"];
  record?: AccountRecord;
  enquiries?: AccountEnquiry[];
}) {
  const router = useRouter();
  const def = kindDef(kind);
  const [title, setTitle] = useState(record?.title ?? "");
  const [fields, setFields] = useState<Record<string, string>>(() => initialFields(kind, record));
  const [internalNotes, setInternalNotes] = useState(record?.internalNotes ?? "");
  const [selected, setSelected] = useState<string[]>([]);
  const [preview, setPreview] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const listing = useMemo(
    () =>
      buildPublicListing({
        id: record?.id ?? "preview",
        kind,
        title: title.trim() || "Untitled",
        fields,
        accountType,
        publisherName,
        keys: selected,
        publishedAt: record?.publicListing?.publishedAt ?? "",
        updatedAt: "",
      }),
    [accountType, fields, kind, publisherName, record?.id, record?.publicListing?.publishedAt, selected, title],
  );

  function payload() {
    return { title, fields, internalNotes };
  }

  async function save() {
    setBusy(true);
    setError("");
    if (record) {
      const result = await sendJson(`/api/account/records/${record.id}`, "PATCH", payload());
      setBusy(false);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setPreview(false);
      router.refresh();
      return;
    }
    const result = await sendJson("/api/account/records", "POST", { kind, ...payload() });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    const created = result.data as { record?: { id: string } };
    router.push(`/workspace/records/${created.record?.id ?? ""}`);
    router.refresh();
  }

  async function confirmPublish() {
    if (!record) {
      setBusy(true);
      setError("");
      const created = await sendJson("/api/account/records", "POST", { kind, ...payload() });
      if (!created.ok) {
        setBusy(false);
        setError(created.error);
        return;
      }
      const id = (created.data as { record?: { id: string } }).record?.id;
      if (!id) {
        setBusy(false);
        setError("Could not save the record.");
        return;
      }
      const published = await sendJson(`/api/account/records/${id}/publish`, "POST", {
        ...payload(),
        keys: selected,
      });
      setBusy(false);
      if (!published.ok) {
        setError(published.error);
        router.push(`/workspace/records/${id}`);
        return;
      }
      router.push(`/workspace/records/${id}`);
      router.refresh();
      return;
    }
    setBusy(true);
    setError("");
    const result = await sendJson(`/api/account/records/${record.id}/publish`, "POST", {
      ...payload(),
      keys: selected,
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setPreview(false);
    setSelected([]);
    router.refresh();
  }

  async function unpublish() {
    if (!record) return;
    setBusy(true);
    setError("");
    const result = await sendJson(`/api/account/records/${record.id}/unpublish`, "POST");
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    router.refresh();
  }

  async function remove() {
    if (!record) return;
    if (!window.confirm("Delete this record? A published listing is removed with it.")) return;
    setBusy(true);
    const result = await sendJson(`/api/account/records/${record.id}`, "DELETE");
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    router.push("/workspace");
    router.refresh();
  }

  const optionalFields = def.fields.filter((field) => field.visibility === "optional" && fields[field.key]?.trim());

  return (
    <div className="grid gap-6">
      {record ? (
        <p className="text-sm" style={{ color: "var(--cc-muted, #94a3b8)" }}>
          Status:{" "}
          <span style={{ color: "var(--cc-title, #fff)" }}>
            {record.publication === "published" ? "Published" : "Private"}
          </span>
          {record.publication === "published"
            ? ". Saving updates the private record. The marketplace keeps the last confirmed listing until you update it."
            : ". This record is visible only in your workspace."}
        </p>
      ) : null}

      <Panel>
        <div className="grid gap-4">
          <label className="grid gap-1 text-sm">
            Title
            <input className="cc-input" value={title} onChange={(event) => setTitle(event.target.value)} required />
          </label>
          {def.fields
            .filter((field) => field.visibility === "optional" || field.visibility === "private")
            .map((field) => (
              <label key={field.key} className="grid gap-1 text-sm">
                <span>
                  {field.label}
                  {field.visibility === "private" ? " · private" : ""}
                </span>
                {field.options ? (
                  <select
                    className="cc-input"
                    value={fields[field.key] ?? ""}
                    onChange={(event) =>
                      setFields((current) => ({ ...current, [field.key]: event.target.value }))
                    }
                  >
                    <option value="">Select</option>
                    {field.options.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                ) : field.multiline ? (
                  <textarea
                    className="cc-input min-h-28"
                    value={fields[field.key] ?? ""}
                    onChange={(event) =>
                      setFields((current) => ({ ...current, [field.key]: event.target.value }))
                    }
                  />
                ) : (
                  <input
                    className="cc-input"
                    value={fields[field.key] ?? ""}
                    onChange={(event) =>
                      setFields((current) => ({ ...current, [field.key]: event.target.value }))
                    }
                  />
                )}
              </label>
            ))}
          <label className="grid gap-1 text-sm">
            Internal notes · private
            <textarea
              className="cc-input min-h-24"
              value={internalNotes}
              onChange={(event) => setInternalNotes(event.target.value)}
            />
          </label>
          <p className="text-xs leading-5" style={{ color: "var(--cc-muted, #94a3b8)" }}>
            Internal notes and commercial relationships stay in your workspace. They are never included in a marketplace listing.
          </p>
          {error ? <p className="text-sm text-rose-300">{error}</p> : null}
          <div className="flex flex-wrap gap-2">
            <button type="button" className="cc-btn-primary px-4 py-2" disabled={busy} onClick={() => void save()}>
              Save
            </button>
            <button
              type="button"
              className="cc-btn-secondary px-4 py-2"
              disabled={busy}
              onClick={() => setPreview(true)}
            >
              Share in Marketplace
            </button>
            {record?.publication === "published" ? (
              <button type="button" className="cc-nav-chip" disabled={busy} onClick={() => void unpublish()}>
                Unpublish
              </button>
            ) : null}
            {record ? (
              <button type="button" className="cc-nav-chip" disabled={busy} onClick={() => void remove()}>
                Delete
              </button>
            ) : null}
          </div>
        </div>
      </Panel>

      {preview ? (
        <Panel>
          <h2 className="font-[family-name:var(--font-fraunces)] text-xl" style={{ color: "var(--cc-title, #fff)" }}>
            Publication preview
          </h2>
          <p className="mt-2 text-sm leading-6" style={{ color: "var(--cc-muted, #94a3b8)" }}>
            Only the information below will become visible. Confirm publication to share it.
          </p>
          <div className="mt-4 grid gap-2 text-sm">
            {optionalFields.length === 0 ? (
              <p style={{ color: "var(--cc-muted, #94a3b8)" }}>
                Add details above if you want to disclose more than the title.
              </p>
            ) : (
              optionalFields.map((field) => (
                <label key={field.key} className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={selected.includes(field.key)}
                    onChange={(event) =>
                      setSelected((current) =>
                        event.target.checked
                          ? [...current, field.key]
                          : current.filter((key) => key !== field.key),
                      )
                    }
                  />
                  <span>
                    <span style={{ color: "var(--cc-muted, #94a3b8)" }}>{field.label}. </span>
                    {fields[field.key]}
                  </span>
                </label>
              ))
            )}
          </div>
          <div
            className="mt-5 rounded-xl border p-4"
            style={{ borderColor: "var(--cc-chrome-border, rgba(255,255,255,0.12))" }}
          >
            <p className="text-xs uppercase tracking-wide" style={{ color: "var(--cc-muted, #94a3b8)" }}>
              {CATEGORY_LABEL[listing.category]}
            </p>
            <h3 className="mt-1 text-lg" style={{ color: "var(--cc-title, #fff)" }}>
              {listing.title}
            </h3>
            <p className="mt-1 text-sm" style={{ color: "var(--cc-muted, #94a3b8)" }}>
              {listing.publisherName}
            </p>
            <dl className="mt-3 grid gap-2">
              {listing.disclosed.map((field) => (
                <div key={field.key}>
                  <dt className="text-xs" style={{ color: "var(--cc-muted, #94a3b8)" }}>
                    {field.label}
                  </dt>
                  <dd className="text-sm">{field.value}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className="cc-btn-primary px-4 py-2" disabled={busy} onClick={() => void confirmPublish()}>
              {record?.publication === "published" ? "Update published listing" : "Confirm publication"}
            </button>
            <button type="button" className="cc-nav-chip" onClick={() => setPreview(false)}>
              Cancel
            </button>
          </div>
        </Panel>
      ) : null}

      {record && enquiries.length > 0 ? (
        <Panel>
          <h2 className="font-[family-name:var(--font-fraunces)] text-xl" style={{ color: "var(--cc-title, #fff)" }}>
            Enquiries
          </h2>
          <ul className="mt-4 grid gap-3">
            {enquiries.map((enquiry) => (
              <li key={enquiry.id} className="text-sm">
                <p style={{ color: "var(--cc-title, #fff)" }}>{enquiry.fromName}</p>
                <p className="mt-1 whitespace-pre-wrap" style={{ color: "var(--cc-muted, #94a3b8)" }}>
                  {enquiry.message}
                </p>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
    </div>
  );
}
