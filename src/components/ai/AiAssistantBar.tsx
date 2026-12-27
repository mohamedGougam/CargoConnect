"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";

const PLACEHOLDER =
  "Explore maritime routes, vessels and transport opportunities...";

const SUGGESTIONS = [
  "2,000 MT steel from Rotterdam to Alexandria",
  "General cargo from Piraeus to Alexandria",
  "Find vessels between Rotterdam and Egypt",
];

interface AiAssistantBarProps {
  onSubmit?: (query: string) => void;
  isSearching?: boolean;
  /** Hide prompt chips while an active route result is showing (avoids overlap). */
  hideSuggestions?: boolean;
  /** Render inside an existing header instead of positioning itself. */
  embedded?: boolean;
  /** Active search text. An empty value after a search clears the field. */
  submittedQuery?: string;
}

/**
 * Compact floating AI search — map remains the hero.
 */
export function AiAssistantBar({
  onSubmit,
  isSearching = false,
  hideSuggestions = false,
  embedded = false,
  submittedQuery = "",
}: AiAssistantBarProps) {
  const [value, setValue] = useState("");
  const [focused, setFocused] = useState(false);
  const previousSubmitted = useRef(submittedQuery);

  useEffect(() => {
    if (submittedQuery) {
      setValue(submittedQuery);
    } else if (previousSubmitted.current) {
      setValue("");
    }
    previousSubmitted.current = submittedQuery;
  }, [submittedQuery]);

  function submitQuery(query: string) {
    const trimmed = query.trim();
    if (!trimmed || isSearching) return;
    setValue(trimmed);
    onSubmit?.(trimmed);
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    submitQuery(value);
  }

  const search = (
    <div className="w-full">
      {embedded ? (
        <div className="mb-1.5 flex items-center justify-center">
          <span
            className="rounded px-1.5 py-px text-[9px] font-semibold tracking-[0.14em] uppercase"
            style={{
              background: "var(--cc-accent-soft, rgba(45,212,191,0.12))",
              color: "var(--cc-section-label, #5eead4)",
            }}
          >
            AI
          </span>
        </div>
      ) : (
        <div className="mb-1.5 flex items-center justify-center gap-2">
          <span
            className="font-[family-name:var(--font-fraunces)] text-[13px] tracking-tight sm:text-sm"
            style={{ color: "var(--cc-title, #fff)" }}
          >
            CargoConnect
          </span>
          <span
            className="rounded px-1.5 py-px text-[9px] font-semibold tracking-[0.14em] uppercase"
            style={{
              background: "var(--cc-accent-soft, rgba(45,212,191,0.12))",
              color: "var(--cc-section-label, #5eead4)",
            }}
          >
            AI
          </span>
        </div>
      )}

      <form
          onSubmit={handleSubmit}
          className={`flex items-center gap-2 rounded-full border px-2.5 py-1.5 shadow-[var(--cc-chrome-shadow,0_10px_32px_rgba(0,0,0,0.38))] backdrop-blur-[10px] transition ${
            focused || isSearching
              ? "border-[color:color-mix(in_srgb,var(--cc-teal,#5eead4)_40%,transparent)] bg-[color:var(--cc-glass,rgba(10,18,28,0.82))]"
              : "border-[color:var(--cc-chrome-border,rgba(255,255,255,0.12))] bg-[color:var(--cc-glass,rgba(10,18,28,0.78))]"
          }`}
        >
          <span
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full ring-1"
            style={{
              background: "var(--cc-accent-soft, rgba(45,212,191,0.12))",
              borderColor: "transparent",
              color: "var(--cc-section-label, #5eead4)",
              boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--cc-teal, #5eead4) 28%, transparent)",
            }}
            aria-hidden
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${isSearching ? "animate-pulse" : ""}`}
              style={{ background: "var(--cc-teal, #5eead4)" }}
            />
          </span>

          <label htmlFor="cc-ai-query" className="sr-only">
            {PLACEHOLDER}
          </label>

          <div className="relative min-h-[1.35rem] min-w-0 flex-1">
            <input
              id="cc-ai-query"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              placeholder={PLACEHOLDER}
              disabled={isSearching}
              className="relative w-full bg-transparent text-[13px] leading-snug outline-none placeholder:text-[color:var(--cc-muted,#94a3b8)] disabled:opacity-70"
              style={{ color: "var(--cc-title, #e8eef5)" }}
              autoComplete="off"
              suppressHydrationWarning
            />
          </div>

          <button
            type="submit"
            disabled={isSearching || !value.trim()}
            className="cc-search-submit shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold tracking-wide transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            style={{
              background: "var(--cc-cta-bg, #0f766e)",
              color: "var(--cc-cta-fg, #f8fafc)",
            }}
          >
            {isSearching ? "…" : "Search"}
          </button>
        </form>

        {!hideSuggestions ? (
          <div className="mt-2 flex justify-center gap-1.5 overflow-hidden px-1">
            {SUGGESTIONS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={isSearching}
                onClick={() => submitQuery(prompt)}
                className="max-w-[42%] truncate rounded-full border px-2.5 py-1 text-[10px] transition hover:opacity-80 disabled:opacity-50"
                style={{
                  borderColor: "var(--cc-chrome-border, rgba(255,255,255,0.12))",
                  background: "color-mix(in srgb, var(--cc-glass, rgba(8,16,28,0.72)) 80%, transparent)",
                  color: "var(--cc-muted, #94a3b8)",
                }}
                title={prompt}
              >
                {prompt}
              </button>
            ))}
          </div>
        ) : null}
    </div>
  );

  if (embedded) return search;

  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex justify-center px-3 pt-4 sm:pt-5">
      <div className="pointer-events-auto w-full max-w-xl">{search}</div>
    </div>
  );
}
