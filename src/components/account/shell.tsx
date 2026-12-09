import Link from "next/link";
import type { ReactNode } from "react";
import { AppearanceToggle } from "@/components/ui/AppearanceToggle";
import type { SessionUser } from "@/server/commercial/auth";
import { SignOutButton } from "./SignOutButton";

export function AccountShell({
  user,
  title,
  lede,
  children,
}: {
  user: SessionUser | null;
  title: string;
  lede?: string;
  children: ReactNode;
}) {
  return (
    <div
      className="min-h-full"
      style={{ background: "var(--cc-page, #071018)", color: "var(--cc-page-fg, #e8eef5)" }}
    >
      <header
        className="sticky top-0 z-20 border-b backdrop-blur-md"
        style={{
          borderColor: "var(--cc-chrome-border, rgba(255,255,255,0.12))",
          background: "var(--cc-glass, rgba(8,16,28,0.88))",
        }}
      >
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <Link
            href="/"
            className="font-[family-name:var(--font-fraunces)] text-lg tracking-tight"
            style={{ color: "var(--cc-title, #fff)" }}
          >
            CargoConnect
          </Link>
          <nav className="flex flex-wrap items-center gap-2">
            <Link href="/" className="cc-nav-chip">
              Map
            </Link>
            <Link href="/marketplace" className="cc-nav-chip">
              Marketplace
            </Link>
            {user ? (
              <Link href="/workspace" className="cc-nav-chip">
                My Workspace
              </Link>
            ) : null}
            {user ? (
              <details className="relative">
                <summary className="cc-nav-chip cursor-pointer list-none">Account</summary>
                <div
                  className="absolute right-0 z-30 mt-2 w-52 rounded-xl border p-2 shadow-xl"
                  style={{
                    borderColor: "var(--cc-chrome-border, rgba(255,255,255,0.12))",
                    background: "var(--cc-panel, #0d1824)",
                  }}
                >
                  <Link href="/account" className="block rounded-lg px-3 py-2 text-sm hover:bg-white/5">
                    My Profile
                  </Link>
                  <Link
                    href="/account/settings"
                    className="block rounded-lg px-3 py-2 text-sm hover:bg-white/5"
                  >
                    Account Settings
                  </Link>
                  <div className="px-1 pt-1">
                    <SignOutButton className="cc-nav-chip w-full justify-center" />
                  </div>
                </div>
              </details>
            ) : (
              <>
                <Link href="/signin" className="cc-nav-chip">
                  Sign In
                </Link>
                <Link href="/signup" className="cc-btn-primary px-3 py-1.5 text-sm">
                  Sign Up
                </Link>
              </>
            )}
            <AppearanceToggle compact />
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8">
        <h1
          className="font-[family-name:var(--font-fraunces)] text-3xl tracking-tight"
          style={{ color: "var(--cc-title, #fff)" }}
        >
          {title}
        </h1>
        {lede ? (
          <p className="mt-2 max-w-2xl text-sm leading-6" style={{ color: "var(--cc-muted, #94a3b8)" }}>
            {lede}
          </p>
        ) : null}
        <div className="mt-8">{children}</div>
      </main>
    </div>
  );
}

export function EmptyState({ title, body }: { title: string; body?: string }) {
  return (
    <div
      className="rounded-2xl border px-6 py-14 text-center"
      style={{
        borderColor: "var(--cc-chrome-border, rgba(255,255,255,0.12))",
        background: "var(--cc-panel, rgba(12,20,32,0.72))",
      }}
    >
      <p
        className="font-[family-name:var(--font-fraunces)] text-xl"
        style={{ color: "var(--cc-title, #fff)" }}
      >
        {title}
      </p>
      {body ? (
        <p className="mx-auto mt-2 max-w-md text-sm leading-6" style={{ color: "var(--cc-muted, #94a3b8)" }}>
          {body}
        </p>
      ) : null}
    </div>
  );
}

export function Panel({ children }: { children: ReactNode }) {
  return (
    <section
      className="rounded-2xl border p-5"
      style={{
        borderColor: "var(--cc-chrome-border, rgba(255,255,255,0.12))",
        background: "var(--cc-panel, rgba(12,20,32,0.72))",
      }}
    >
      {children}
    </section>
  );
}
