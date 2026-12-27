"use client";

import { useEffect, type ReactNode } from "react";

export type DetailDrawerKind = "vessel" | "port";

interface DetailDrawerProps {
  open: boolean;
  kind: DetailDrawerKind;
  title: string;
  subtitle?: string;
  status?: string;
  onClose: () => void;
  children: ReactNode;
  footerHint?: string;
}

/**
 * Premium contextual details drawer.
 * Overlays the map from the right; scrolls internally; no page overflow.
 */
export function DetailDrawer({
  open,
  kind,
  title,
  subtitle,
  status,
  onClose,
  children,
  footerHint,
}: DetailDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const kindLabel = kind === "vessel" ? "Vessel" : "Port";

  return (
    <aside
      className={`pointer-events-none absolute inset-y-0 right-0 z-40 flex justify-end transition-[visibility] duration-200 ${
        open ? "visible" : "invisible delay-200"
      }`}
      aria-hidden={!open}
    >
      <div
        className={`cc-detail-drawer pointer-events-auto flex h-full w-[min(420px,90vw)] max-w-[460px] flex-col overflow-hidden border-l backdrop-blur-md transition-transform duration-[220ms] ease-out sm:w-[min(440px,92vw)] ${
          open ? "translate-x-0" : "translate-x-full"
        }`}
        style={{
          background: "color-mix(in srgb, var(--cc-panel, #ffffff) 96%, transparent)",
          borderColor: "var(--cc-panel-border, rgba(255,255,255,0.1))",
          color: "var(--cc-title, #e8eef5)",
          boxShadow: "-18px 0 40px rgba(28, 24, 20, 0.12)",
        }}
        role="dialog"
        aria-modal="false"
        aria-label={`${kindLabel} details`}
      >
        <header
          className="shrink-0 border-b px-6 pt-5 pb-4"
          style={{ borderColor: "var(--cc-panel-border, rgba(255,255,255,0.08))" }}
        >
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <p
                className="text-[10px] font-semibold tracking-[0.2em] uppercase"
                style={{ color: "var(--cc-section-label, #5eead4)" }}
              >
                Details · {kindLabel}
              </p>
              <h2 className="mt-2 break-words font-[family-name:var(--font-fraunces)] text-[1.65rem] leading-tight">
                {title || "—"}
              </h2>
              {subtitle ? (
                <p
                  className="mt-1.5 text-[13px] leading-snug"
                  style={{ color: "var(--cc-muted, #94a3b8)" }}
                >
                  {subtitle}
                </p>
              ) : null}
              {status ? (
                <span
                  className="mt-3 inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-medium tracking-wide"
                  style={{
                    borderColor: "color-mix(in srgb, var(--cc-teal, #5eead4) 35%, transparent)",
                    background: "var(--cc-accent-soft, rgba(45,212,191,0.12))",
                    color: "var(--cc-section-label, #5eead4)",
                  }}
                >
                  {status}
                </span>
              ) : null}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition hover:opacity-80"
              style={{
                borderColor: "var(--cc-chrome-border, rgba(255,255,255,0.12))",
                color: "var(--cc-title, #e8eef5)",
              }}
              aria-label="Close details"
            >
              <CloseIcon />
            </button>
          </div>
        </header>

        <div className="cc-drawer-scroll min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-6 py-5">
          {children}
        </div>

        {footerHint ? (
          <footer
            className="shrink-0 border-t px-6 py-3.5 text-[11px] leading-relaxed"
            style={{
              borderColor: "var(--cc-panel-border, rgba(255,255,255,0.08))",
              color: "var(--cc-muted, #94a3b8)",
            }}
          >
            {footerHint}
          </footer>
        ) : null}
      </div>
    </aside>
  );
}

interface DetailSectionProps {
  title: string;
  children: ReactNode;
  accent?: "teal" | "sky";
}

export function DetailSection({ title, children, accent = "teal" }: DetailSectionProps) {
  return (
    <section className="mb-5 last:mb-2">
      <h3
        className="mb-2 text-[11px] font-semibold tracking-[0.16em] uppercase"
        style={{
          color:
            accent === "sky"
              ? "var(--cc-ocean, #7f93a3)"
              : "var(--cc-section-label, #5eead4)",
        }}
      >
        {title}
      </h3>
      <div className="space-y-0.5">{children}</div>
    </section>
  );
}

interface DetailFieldProps {
  label: string;
  value?: string | number | null;
  /** Show a muted placeholder when value is empty */
  fallback?: string;
}

export function DetailField({ label, value, fallback }: DetailFieldProps) {
  const empty = value === undefined || value === null || value === "" || value === "—";
  if (empty && fallback === undefined) return null;

  return (
    <div className="grid grid-cols-[minmax(0,38%)_minmax(0,62%)] items-start gap-x-4 gap-y-1 rounded-lg px-2.5 py-2 hover:bg-[color:color-mix(in_srgb,var(--cc-title)_6%,transparent)]">
      <dt
        className="pt-0.5 text-[12px] leading-snug"
        style={{ color: "var(--cc-muted, #94a3b8)" }}
      >
        {label}
      </dt>
      <dd
        className={`break-words text-right text-[13.5px] leading-snug ${empty ? "" : "font-medium"}`}
        style={{ color: empty ? "var(--cc-muted, #94a3b8)" : "var(--cc-title, #e8eef5)" }}
      >
        {empty ? fallback : value}
      </dd>
    </div>
  );
}

function CloseIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
      <path
        d="M3 3l8 8M11 3l-8 8"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}
