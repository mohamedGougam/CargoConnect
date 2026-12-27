"use client";

interface CommercialDrawerActionsProps {
  hasActiveSearch: boolean;
  onCheckPrice: () => void;
  onMakeReservation: () => void;
}

/**
 * Primary commercial CTAs inside vessel/port drawers.
 * Click allowed without login — auth gate runs when the workflow proceeds.
 */
export function CommercialDrawerActions({
  hasActiveSearch,
  onCheckPrice,
  onMakeReservation,
}: CommercialDrawerActionsProps) {
  return (
    <div
      className="mt-5 border-t pt-4"
      style={{ borderColor: "var(--cc-panel-border, rgba(255,255,255,0.08))" }}
    >
      <p
        className="mb-2 text-[11px] font-semibold tracking-[0.16em] uppercase"
        style={{ color: "var(--cc-section-label, #5eead4)" }}
      >
        Commercial
      </p>
      <p
        className="mb-3 text-[11px] leading-relaxed"
        style={{ color: "var(--cc-muted, #94a3b8)" }}
      >
        Commercial availability not confirmed.
        {hasActiveSearch
          ? " Uses your current route search context (origin, destination, cargo)."
          : " No active route search — origin and destination may need confirmation next."}
      </p>
      <div className="flex flex-col gap-2">
        <button
          type="button"
          onClick={onCheckPrice}
          className="w-full rounded-full px-4 py-2.5 text-[13px] font-semibold transition hover:opacity-95"
          style={{
            background: "var(--cc-cta-bg, rgba(45,212,191,0.9))",
            color: "var(--cc-cta-fg, #020617)",
          }}
        >
          Check Current Price
        </button>
        <button
          type="button"
          onClick={onMakeReservation}
          className="w-full rounded-full border px-4 py-2.5 text-[13px] font-medium transition hover:opacity-90"
          style={{
            borderColor: "var(--cc-panel-border, rgba(255,255,255,0.15))",
            background: "var(--cc-accent-soft, rgba(255,255,255,0.04))",
            color: "var(--cc-title, #e8eef5)",
          }}
        >
          Make a Reservation Request
        </button>
      </div>
    </div>
  );
}
