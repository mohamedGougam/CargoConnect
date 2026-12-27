/**
 * Product UI appearance (Night / Day).
 * Day tokens follow the polished maritime Day View: light sea, navy text, teal accent.
 */

import {
  VISUAL_THEME_STORAGE_KEY,
  applyThemeCssVars,
  resolveVisualTheme,
  type VisualThemeId,
} from "@/lib/map/visualThemes";

export type UiAppearanceId = "night" | "day";

export const UI_APPEARANCE_IDS: UiAppearanceId[] = ["night", "day"];

export const UI_APPEARANCE_LABELS: Record<UiAppearanceId, string> = {
  night: "Night",
  day: "Day",
};

export const UI_APPEARANCE_STORAGE_KEY = "cc_ui_appearance";
export const UI_APPEARANCE_EVENT = "cc-ui-appearance";
export const DEFAULT_UI_APPEARANCE: UiAppearanceId = "day";

/** Inline boot script: apply saved Night before first paint; otherwise keep Day. */
export const APPEARANCE_BOOTSTRAP_SCRIPT = `(function(){try{var a=localStorage.getItem("${UI_APPEARANCE_STORAGE_KEY}");if(a!=="day"&&a!=="night"){var m=sessionStorage.getItem("${VISUAL_THEME_STORAGE_KEY}");a=(!m||m==="day-view")?"day":"night";}document.documentElement.setAttribute("data-cc-ui",a);}catch(e){document.documentElement.setAttribute("data-cc-ui","day");}})();`;

/** Map visual theme that pairs with each appearance. */
export function mapThemeForAppearance(appearance: UiAppearanceId): VisualThemeId {
  return appearance === "day" ? "day-view" : "premium-maritime";
}

export function appearanceForMapTheme(themeId: string | null | undefined): UiAppearanceId {
  return themeId === "day-view" ? "day" : "night";
}

export function notifyAppearanceChange(appearance: UiAppearanceId): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent(UI_APPEARANCE_EVENT, { detail: appearance }),
  );
}

export function applyUiAppearance(
  root: HTMLElement,
  appearance: UiAppearanceId,
): void {
  root.dataset.ccUi = appearance;

  if (appearance === "day") {
    root.style.setProperty("--cc-page", "#f6f3ed");
    root.style.setProperty("--cc-page-fg", "#152033");
    root.style.setProperty("--cc-muted", "#475569");
    root.style.setProperty("--cc-muted-soft", "#64748b");
    root.style.setProperty("--cc-header-bg", "rgba(255, 255, 255, 0.94)");
    root.style.setProperty("--cc-panel", "rgba(255, 255, 255, 0.96)");
    root.style.setProperty("--cc-panel-border", "rgba(51, 65, 85, 0.14)");
    root.style.setProperty("--cc-input-bg", "#ffffff");
    root.style.setProperty("--cc-input-border", "rgba(51, 65, 85, 0.16)");
    root.style.setProperty("--cc-input-fg", "#152033");
    root.style.setProperty("--cc-nav-fg", "#334155");
    root.style.setProperty("--cc-title", "#152033");
    root.style.setProperty("--cc-section-label", "#0f766e");
    root.style.setProperty("--cc-cta-bg", "#0f766e");
    root.style.setProperty("--cc-cta-fg", "#f8fafc");
    root.style.setProperty("--cc-accent-soft", "rgba(15, 118, 110, 0.12)");
    root.style.setProperty("--cc-page-glow", "transparent");
    root.style.setProperty("--cc-teal", "#0f766e");
    root.style.setProperty("--cc-ocean", "#3d6f8a");
  } else {
    root.style.setProperty("--cc-page", "#071018");
    root.style.setProperty("--cc-page-fg", "#e8eef5");
    root.style.setProperty("--cc-muted", "#94a3b8");
    root.style.setProperty("--cc-muted-soft", "#64748b");
    root.style.setProperty("--cc-header-bg", "rgba(7, 16, 24, 0.92)");
    root.style.setProperty("--cc-panel", "rgba(12, 20, 32, 0.65)");
    root.style.setProperty("--cc-panel-border", "rgba(255, 255, 255, 0.08)");
    root.style.setProperty("--cc-input-bg", "rgba(0, 0, 0, 0.25)");
    root.style.setProperty("--cc-input-border", "rgba(255, 255, 255, 0.12)");
    root.style.setProperty("--cc-input-fg", "#f8fafc");
    root.style.setProperty("--cc-nav-fg", "#cbd5e1");
    root.style.setProperty("--cc-title", "#ffffff");
    root.style.setProperty("--cc-section-label", "rgba(94, 234, 212, 0.85)");
    root.style.setProperty("--cc-cta-bg", "rgba(45, 212, 191, 0.9)");
    root.style.setProperty("--cc-cta-fg", "#020617");
    root.style.setProperty("--cc-accent-soft", "rgba(45, 212, 191, 0.12)");
    root.style.setProperty("--cc-page-glow", "transparent");
    root.style.setProperty("--cc-teal", "#5eead4");
    root.style.setProperty("--cc-ocean", "#0f766e");
  }
}

export function readStoredAppearance(): UiAppearanceId {
  if (typeof window === "undefined") return DEFAULT_UI_APPEARANCE;
  try {
    const raw = window.localStorage.getItem(UI_APPEARANCE_STORAGE_KEY);
    if (raw === "day" || raw === "night") return raw;
    // Fall back to map theme explorer choice for coherence
    const mapTheme = window.sessionStorage.getItem(VISUAL_THEME_STORAGE_KEY);
    if (mapTheme) return appearanceForMapTheme(mapTheme);
    return DEFAULT_UI_APPEARANCE;
  } catch {
    return DEFAULT_UI_APPEARANCE;
  }
}

/** Persist appearance and keep the paired map theme in sync. */
export function persistAppearance(appearance: UiAppearanceId): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(UI_APPEARANCE_STORAGE_KEY, appearance);
    window.sessionStorage.setItem(
      VISUAL_THEME_STORAGE_KEY,
      mapThemeForAppearance(appearance),
    );
  } catch {
    /* ignore */
  }
  // Map theme first, then UI chrome so commercial tokens win on shared accents.
  applyThemeCssVars(
    document.documentElement,
    resolveVisualTheme(mapThemeForAppearance(appearance)),
  );
  applyUiAppearance(document.documentElement, appearance);
  notifyAppearanceChange(appearance);
}
