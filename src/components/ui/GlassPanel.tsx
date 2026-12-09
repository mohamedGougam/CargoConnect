import type { ReactNode } from "react";

interface GlassPanelProps {
  children: ReactNode;
  className?: string;
}

export function GlassPanel({ children, className = "" }: GlassPanelProps) {
  return (
    <div
      className={`rounded-2xl border shadow-[var(--cc-chrome-shadow,0_12px_40px_rgba(0,0,0,0.35))] backdrop-blur-md ${className}`}
      style={{
        background: "var(--cc-glass, rgba(12,22,34,0.82))",
        borderColor: "var(--cc-chrome-border, rgba(255,255,255,0.15))",
        color: "var(--cc-title, #e8eef5)",
      }}
    >
      {children}
    </div>
  );
}
