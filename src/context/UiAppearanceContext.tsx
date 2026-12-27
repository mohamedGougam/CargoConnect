"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  DEFAULT_UI_APPEARANCE,
  persistAppearance,
  readStoredAppearance,
  UI_APPEARANCE_EVENT,
  type UiAppearanceId,
} from "@/lib/ui/appearance";

type UiAppearanceContextValue = {
  appearance: UiAppearanceId;
  setAppearance: (id: UiAppearanceId) => void;
};

const UiAppearanceContext = createContext<UiAppearanceContextValue | null>(null);

export function UiAppearanceProvider({ children }: { children: ReactNode }) {
  // Match SSR Day default on the first client render; saved Night is applied
  // before paint by the boot script, then synced here after hydration.
  const [appearance, setAppearanceState] =
    useState<UiAppearanceId>(DEFAULT_UI_APPEARANCE);

  useLayoutEffect(() => {
    const initial = readStoredAppearance();
    setAppearanceState(initial);
    persistAppearance(initial);
  }, []);

  useEffect(() => {
    const onExternal = (event: Event) => {
      const next = (event as CustomEvent<UiAppearanceId>).detail;
      if (next === "day" || next === "night") {
        setAppearanceState(next);
      }
    };
    window.addEventListener(UI_APPEARANCE_EVENT, onExternal);
    return () => window.removeEventListener(UI_APPEARANCE_EVENT, onExternal);
  }, []);

  const setAppearance = useCallback((id: UiAppearanceId) => {
    setAppearanceState(id);
    persistAppearance(id);
  }, []);

  const value = useMemo(
    () => ({ appearance, setAppearance }),
    [appearance, setAppearance],
  );

  return (
    <UiAppearanceContext.Provider value={value}>
      {children}
    </UiAppearanceContext.Provider>
  );
}

export function useUiAppearance(): UiAppearanceContextValue {
  const ctx = useContext(UiAppearanceContext);
  if (!ctx) {
    return {
      appearance: DEFAULT_UI_APPEARANCE,
      setAppearance: () => undefined,
    };
  }
  return ctx;
}
