"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { PROFILE_FIELDS, type ProfileField } from "@/domain/account/catalogue";
import type { AccountProfile, AccountType } from "@/domain/account/types";
import { sendJson } from "./api";

export function ProfileForm({
  accountType,
  fullName,
  companyName,
  phone,
  profile,
}: {
  accountType: AccountType;
  fullName: string;
  companyName: string;
  phone: string;
  profile: AccountProfile;
}) {
  const router = useRouter();
  const fields = PROFILE_FIELDS[accountType];
  const [values, setValues] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = { fullName, companyName, phone, ...profile };
    return initial;
  });
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  function valueOf(field: ProfileField): string {
    return values[field.key] ?? "";
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setSaved(false);
    setError("");
    const nextProfile: Partial<AccountProfile> = {};
    for (const field of fields) {
      if (field.key === "fullName" || field.key === "companyName" || field.key === "phone") continue;
      nextProfile[field.key] = values[field.key] ?? "";
    }
    const result = await sendJson("/api/account", "PATCH", {
      fullName: values.fullName || fullName,
      companyName: values.companyName ?? companyName,
      phone: values.phone ?? phone,
      profile: { ...profile, ...nextProfile },
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setSaved(true);
    router.refresh();
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="grid max-w-2xl gap-4">
      {fields.map((field) => (
        <label key={field.key} className="grid gap-1 text-sm">
          {field.label}
          {field.multiline ? (
            <textarea
              className="cc-input min-h-28"
              value={valueOf(field)}
              onChange={(event) => setValues((current) => ({ ...current, [field.key]: event.target.value }))}
            />
          ) : (
            <input
              className="cc-input"
              value={valueOf(field)}
              onChange={(event) => setValues((current) => ({ ...current, [field.key]: event.target.value }))}
            />
          )}
        </label>
      ))}
      {error ? <p className="text-sm text-rose-300">{error}</p> : null}
      {saved ? (
        <p className="text-sm" style={{ color: "var(--cc-muted, #94a3b8)" }}>
          Profile saved.
        </p>
      ) : null}
      <button className="cc-btn-primary w-fit px-4 py-2" disabled={busy} type="submit">
        {busy ? "Saving…" : "Save profile"}
      </button>
    </form>
  );
}
