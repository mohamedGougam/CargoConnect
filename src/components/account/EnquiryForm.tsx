"use client";

import Link from "next/link";
import { useState } from "react";
import { sendJson } from "./api";

export function EnquiryForm({ listingId, signedIn }: { listingId: string; signedIn: boolean }) {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!signedIn) {
    return (
      <p className="text-sm" style={{ color: "var(--cc-muted, #94a3b8)" }}>
        <Link href={`/signin?next=/marketplace/${listingId}`} className="underline">
          Sign in
        </Link>{" "}
        to send an enquiry.
      </p>
    );
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const result = await sendJson(`/api/marketplace/listings/${listingId}/enquire`, "POST", { message });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setMessage("");
    setSent(true);
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="grid gap-3">
      <label className="grid gap-1 text-sm">
        Enquiry
        <textarea
          className="cc-input min-h-28"
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          required
        />
      </label>
      {error ? <p className="text-sm text-rose-300">{error}</p> : null}
      {sent ? (
        <p className="text-sm" style={{ color: "var(--cc-muted, #94a3b8)" }}>
          Enquiry sent.
        </p>
      ) : null}
      <button className="cc-btn-primary w-fit px-4 py-2" disabled={busy} type="submit">
        {busy ? "Sending…" : "Send enquiry"}
      </button>
    </form>
  );
}
