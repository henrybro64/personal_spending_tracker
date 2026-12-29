export type Appearance = "classic" | "fluent-dark" | "fluent-light";

export const APPEARANCE_STORAGE_KEY = "spending-tracker-appearance";
export const DEFAULT_APPEARANCE: Appearance = "classic";

const APPEARANCES: readonly Appearance[] = [
  "classic",
  "fluent-dark",
  "fluent-light",
];

export function isAppearance(value: unknown): value is Appearance {
  return (
    typeof value === "string" &&
    (APPEARANCES as readonly string[]).includes(value)
  );
}

export function parseAppearance(raw: unknown): Appearance {
  return isAppearance(raw) ? raw : DEFAULT_APPEARANCE;
}

export function colorSchemeFor(appearance: Appearance): "dark" | "light" {
  return appearance === "fluent-dark" ? "dark" : "light";
}

type AppearanceStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

function resolveStorage(
  storage: AppearanceStorage | null | undefined
): AppearanceStorage | null {
  if (storage !== undefined) {
    return storage;
  }
  if (typeof window === "undefined") {
    return null;
  }
  // Accessing window.localStorage can throw, not only getItem/setItem.
  return window.localStorage;
}

export function readStoredAppearance(
  storage?: AppearanceStorage | null
): Appearance {
  try {
    const resolved = resolveStorage(storage);
    if (!resolved) {
      return DEFAULT_APPEARANCE;
    }
    return parseAppearance(resolved.getItem(APPEARANCE_STORAGE_KEY));
  } catch {
    return DEFAULT_APPEARANCE;
  }
}

export function writeStoredAppearance(
  appearance: Appearance,
  storage?: AppearanceStorage | null
): void {
  try {
    const resolved = resolveStorage(storage);
    if (!resolved) {
      return;
    }
    resolved.setItem(APPEARANCE_STORAGE_KEY, appearance);
  } catch {
    // Private mode and blocked storage throw; keep the in-memory choice.
  }
}

export function applyAppearanceToDocument(appearance: Appearance): void {
  if (typeof document === "undefined") {
    return;
  }
  const root = document.documentElement;
  root.dataset.appearance = appearance;
  root.style.colorScheme = colorSchemeFor(appearance);
}

// Runs in <head> before first paint. Do not write storage here.
export const APPEARANCE_BOOT_SCRIPT = `(function(){try{var a=localStorage.getItem(${JSON.stringify(
  APPEARANCE_STORAGE_KEY
)});if(a!=="fluent-dark"&&a!=="fluent-light"){a="classic";}var e=document.documentElement;e.dataset.appearance=a;e.style.colorScheme=a==="fluent-dark"?"dark":"light";}catch(x){document.documentElement.dataset.appearance="classic";}})();`;
