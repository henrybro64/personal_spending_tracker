import assert from "node:assert/strict";
import { test } from "node:test";

import {
  APPEARANCE_STORAGE_KEY,
  parseAppearance,
  readStoredAppearance,
  writeStoredAppearance,
  type Appearance,
} from "../app/appearance";

function memoryStorage(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return {
    getItem(key: string) {
      return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
    },
    setItem(key: string, value: string) {
      data[key] = value;
    },
    data,
  };
}

test("unknown, empty or thrown storage gives classic", () => {
  assert.equal(parseAppearance(undefined), "classic");
  assert.equal(parseAppearance(null), "classic");
  assert.equal(parseAppearance(""), "classic");
  assert.equal(parseAppearance("dark"), "classic");
  assert.equal(readStoredAppearance(memoryStorage()), "classic");
  assert.equal(
    readStoredAppearance({
      getItem() {
        throw new Error("blocked");
      },
      setItem() {
        throw new Error("blocked");
      },
    }),
    "classic"
  );
});

test("a throwing localStorage getter gives classic", () => {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      get localStorage() {
        throw new Error("blocked");
      },
    },
  });
  try {
    assert.equal(readStoredAppearance(), "classic");
    assert.doesNotThrow(() => writeStoredAppearance("fluent-dark"));
  } finally {
    if (previousWindow) {
      Object.defineProperty(globalThis, "window", previousWindow);
    } else {
      Reflect.deleteProperty(globalThis, "window");
    }
  }
});

test("each valid appearance value round-trips", () => {
  const values: Appearance[] = ["classic", "fluent-dark", "fluent-light"];
  for (const appearance of values) {
    const storage = memoryStorage();
    writeStoredAppearance(appearance, storage);
    assert.equal(storage.data[APPEARANCE_STORAGE_KEY], appearance);
    assert.equal(readStoredAppearance(storage), appearance);
    assert.equal(parseAppearance(appearance), appearance);
  }
});
