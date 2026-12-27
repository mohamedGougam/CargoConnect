"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { AccountType } from "@/domain/account/types";
import { SignOutButton } from "./SignOutButton";

interface BarUser {
  fullName: string;
  accountType: AccountType | null;
}

export function MapAccountBar() {
  const [user, setUser] = useState<BarUser | null>(null);

  useEffect(() => {
    let active = true;
    void fetch("/api/auth/me")
      .then((response) => response.json())
      .then((data: { user?: BarUser | null }) => {
        if (active) setUser(data.user ?? null);
      })
      .catch(() => {
        if (active) setUser(null);
      });
    return () => {
      active = false;
    };
  }, []);

  if (!user) {
    return (
      <div className="flex items-center gap-2">
        <Link href="/marketplace" className="cc-nav-chip">
          Marketplace
        </Link>
        <Link href="/signin" className="cc-nav-chip">
          Sign In
        </Link>
        <Link href="/signup" className="cc-btn-primary px-3 py-1.5 text-sm">
          Sign Up
        </Link>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <Link href="/marketplace" className="cc-nav-chip">
        Marketplace
      </Link>
      <Link href="/workspace" className="cc-nav-chip">
        My Workspace
      </Link>
      <details className="relative">
        <summary className="cc-nav-chip cursor-pointer list-none">Account</summary>
        <div
          className="absolute right-0 z-40 mt-2 w-52 rounded-xl border p-2 shadow-xl"
          style={{
            borderColor: "var(--cc-chrome-border, rgba(255,255,255,0.12))",
            background: "var(--cc-panel, #0d1824)",
            color: "var(--cc-title, #fff)",
          }}
        >
          <Link
            href="/account"
            className="block rounded-lg px-3 py-2 text-sm hover:bg-[color:color-mix(in_srgb,var(--cc-title)_6%,transparent)]"
          >
            My Profile
          </Link>
          <Link
            href="/account/settings"
            className="block rounded-lg px-3 py-2 text-sm hover:bg-[color:color-mix(in_srgb,var(--cc-title)_6%,transparent)]"
          >
            Account Settings
          </Link>
          <div className="px-1 pt-1">
            <SignOutButton className="cc-nav-chip w-full justify-center" />
          </div>
        </div>
      </details>
    </div>
  );
}
