"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import {
  applyAppearanceToDocument,
  DEFAULT_APPEARANCE,
  readStoredAppearance,
  writeStoredAppearance,
  type Appearance,
} from "./appearance";

type AppearanceContextValue = {
  appearance: Appearance;
  setAppearance: (next: Appearance) => void;
};

const AppearanceContext = createContext<AppearanceContextValue | null>(null);

export function AppearanceProvider({ children }: { children: ReactNode }) {
  // Keep the first client render identical to the server render. The head
  // script has already applied the stored appearance to <html>.
  const [appearance, setAppearanceState] =
    useState<Appearance>(DEFAULT_APPEARANCE);
  const [hasReadStoredAppearance, setHasReadStoredAppearance] = useState(false);

  useEffect(() => {
    setAppearanceState(readStoredAppearance());
    setHasReadStoredAppearance(true);
  }, []);

  useEffect(() => {
    if (!hasReadStoredAppearance) {
      return;
    }
    applyAppearanceToDocument(appearance);
    writeStoredAppearance(appearance);
  }, [appearance, hasReadStoredAppearance]);

  const setAppearance = useCallback((next: Appearance) => {
    setAppearanceState(next);
  }, []);

  const value = useMemo(
    () => ({ appearance, setAppearance }),
    [appearance, setAppearance]
  );

  return (
    <AppearanceContext.Provider value={value}>
      {children}
    </AppearanceContext.Provider>
  );
}

export function useAppearance() {
  const context = useContext(AppearanceContext);
  if (!context) {
    throw new Error("useAppearance must be used within AppearanceProvider");
  }
  return context;
}
