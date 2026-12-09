"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import {
  ACCOUNT_TYPE_LABEL,
  ACCOUNT_TYPE_SUMMARY,
} from "@/domain/account/catalogue";
import { ACCOUNT_TYPES, type AccountType } from "@/domain/account/types";
import { sendJson } from "./api";

function safeNext(value: string | null): string {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/";
  return value;
}

export function AccountTypeChoices({
  value,
  onChange,
}: {
  value: AccountType | null;
  onChange: (type: AccountType) => void;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {ACCOUNT_TYPES.map((type) => {
        const selected = value === type;
        return (
          <button
            key={type}
            type="button"
            onClick={() => onChange(type)}
            className="rounded-2xl border p-4 text-left transition"
            style={{
              borderColor: selected
                ? "var(--cc-cta-bg, #5eead4)"
                : "var(--cc-chrome-border, rgba(255,255,255,0.12))",
              background: "var(--cc-panel, rgba(12,20,32,0.72))",
              color: "var(--cc-title, #fff)",
            }}
            aria-pressed={selected}
          >
            <span className="block font-[family-name:var(--font-fraunces)] text-lg leading-snug">
              {ACCOUNT_TYPE_LABEL[type]}
            </span>
            <span className="mt-2 block text-sm leading-6" style={{ color: "var(--cc-muted, #94a3b8)" }}>
              {ACCOUNT_TYPE_SUMMARY[type]}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function nameLabel(type: AccountType): string {
  if (type === "logistics-company") return "Company name";
  if (type === "broker") return "Broker or company name";
  return "Individual or company name";
}

export function SignUpFlow() {
  const router = useRouter();
  const [accountType, setAccountType] = useState<AccountType | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!accountType) return;
    setBusy(true);
    setError("");
    const result = await sendJson("/api/auth", "POST", {
      action: "signup",
      accountType,
      fullName: name,
      companyName: accountType === "cargo-owner" ? undefined : name,
      email,
      password,
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    router.push("/");
    router.refresh();
  }

  return (
    <div className="mx-auto max-w-3xl">
      <AccountTypeChoices value={accountType} onChange={setAccountType} />
      {accountType ? (
        <form onSubmit={(event) => void submit(event)} className="mt-6 grid gap-4">
          <label className="grid gap-1 text-sm">
            {nameLabel(accountType)}
            <input className="cc-input" value={name} onChange={(event) => setName(event.target.value)} required />
          </label>
          <label className="grid gap-1 text-sm">
            Email
            <input
              className="cc-input"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </label>
          <label className="grid gap-1 text-sm">
            Password
            <input
              className="cc-input"
              type="password"
              autoComplete="new-password"
              minLength={8}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </label>
          {error ? <p className="text-sm text-rose-300">{error}</p> : null}
          <button className="cc-btn-primary w-fit px-5 py-2.5" disabled={busy} type="submit">
            {busy ? "Creating account…" : "Create account"}
          </button>
        </form>
      ) : (
        <p className="mt-6 text-sm" style={{ color: "var(--cc-muted, #94a3b8)" }}>
          Select an account type to continue.
        </p>
      )}
      <p className="mt-8 text-sm" style={{ color: "var(--cc-muted, #94a3b8)" }}>
        Already registered?{" "}
        <Link href="/signin" className="underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}

export function SignInFlow() {
  const router = useRouter();
  const params = useSearchParams();
  const [accountType, setAccountType] = useState<AccountType | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!accountType) return;
    setBusy(true);
    setError("");
    const result = await sendJson("/api/auth", "POST", {
      action: "login",
      accountType,
      email,
      password,
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    router.push(safeNext(params.get("next")));
    router.refresh();
  }

  return (
    <div className="mx-auto max-w-3xl">
      <AccountTypeChoices value={accountType} onChange={setAccountType} />
      {accountType ? (
        <form onSubmit={(event) => void submit(event)} className="mt-6 grid max-w-md gap-4">
          <label className="grid gap-1 text-sm">
            Email
            <input
              className="cc-input"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </label>
          <label className="grid gap-1 text-sm">
            Password
            <input
              className="cc-input"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </label>
          {error ? <p className="text-sm text-rose-300">{error}</p> : null}
          <button className="cc-btn-primary w-fit px-5 py-2.5" disabled={busy} type="submit">
            {busy ? "Signing in…" : "Sign in"}
          </button>
        </form>
      ) : (
        <p className="mt-6 text-sm" style={{ color: "var(--cc-muted, #94a3b8)" }}>
          Select the account type you registered with.
        </p>
      )}
      <p className="mt-8 text-sm" style={{ color: "var(--cc-muted, #94a3b8)" }}>
        New to CargoConnect?{" "}
        <Link href="/signup" className="underline">
          Create an account
        </Link>
      </p>
    </div>
  );
}
