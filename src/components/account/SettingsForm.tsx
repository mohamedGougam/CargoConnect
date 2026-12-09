"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ACCOUNT_TYPE_LABEL } from "@/domain/account/catalogue";
import type { AccountType } from "@/domain/account/types";
import { sendJson } from "./api";
import { AccountTypeChoices } from "./AuthFlows";

export function SettingsForm({
  email,
  accountType,
}: {
  email: string;
  accountType: AccountType | null;
}) {
  const router = useRouter();
  const [chosen, setChosen] = useState<AccountType | null>(accountType);
  const [typeError, setTypeError] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [passwordSaved, setPasswordSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  async function saveType() {
    if (!chosen) return;
    setBusy(true);
    setTypeError("");
    const result = await sendJson("/api/account", "PATCH", { accountType: chosen });
    setBusy(false);
    if (!result.ok) {
      setTypeError(result.error);
      return;
    }
    router.push("/");
    router.refresh();
  }

  async function savePassword(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setPasswordSaved(false);
    setPasswordError("");
    const result = await sendJson("/api/account/password", "POST", { currentPassword, newPassword });
    setBusy(false);
    if (!result.ok) {
      setPasswordError(result.error);
      return;
    }
    setCurrentPassword("");
    setNewPassword("");
    setPasswordSaved(true);
  }

  return (
    <div className="grid max-w-3xl gap-8">
      <section className="grid gap-2 text-sm">
        <p style={{ color: "var(--cc-muted, #94a3b8)" }}>Email</p>
        <p style={{ color: "var(--cc-title, #fff)" }}>{email}</p>
        <p className="mt-3" style={{ color: "var(--cc-muted, #94a3b8)" }}>
          Account type
        </p>
        {accountType ? (
          <p style={{ color: "var(--cc-title, #fff)" }}>{ACCOUNT_TYPE_LABEL[accountType]}</p>
        ) : (
          <div className="grid gap-4">
            <AccountTypeChoices value={chosen} onChange={setChosen} />
            {typeError ? <p className="text-sm text-rose-300">{typeError}</p> : null}
            <button type="button" className="cc-btn-primary w-fit px-4 py-2" disabled={!chosen || busy} onClick={() => void saveType()}>
              Save account type
            </button>
          </div>
        )}
      </section>
      <form onSubmit={(event) => void savePassword(event)} className="grid max-w-md gap-4">
        <h2 className="font-[family-name:var(--font-fraunces)] text-xl" style={{ color: "var(--cc-title, #fff)" }}>
          Password
        </h2>
        <label className="grid gap-1 text-sm">
          Current password
          <input
            className="cc-input"
            type="password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
            required
          />
        </label>
        <label className="grid gap-1 text-sm">
          New password
          <input
            className="cc-input"
            type="password"
            autoComplete="new-password"
            minLength={8}
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            required
          />
        </label>
        {passwordError ? <p className="text-sm text-rose-300">{passwordError}</p> : null}
        {passwordSaved ? (
          <p className="text-sm" style={{ color: "var(--cc-muted, #94a3b8)" }}>
            Password updated.
          </p>
        ) : null}
        <button className="cc-btn-primary w-fit px-4 py-2" disabled={busy} type="submit">
          Update password
        </button>
      </form>
    </div>
  );
}
