import assert from "node:assert/strict";
import { test } from "node:test";

import {
  QUICK_FACTS_EMPTY,
  filteredTransactionCount,
  formatQuickFactCount,
  formatQuickFactCurrency,
  newestUploadTimestamp,
  safeDisplayText,
  topCategoryFromBreakdown,
} from "../app/dashboard-pilot/quick-facts";

test("quick facts never render NaN or undefined", () => {
  assert.equal(safeDisplayText(undefined), QUICK_FACTS_EMPTY);
  assert.equal(safeDisplayText(null), QUICK_FACTS_EMPTY);
  assert.equal(safeDisplayText("NaN"), QUICK_FACTS_EMPTY);
  assert.equal(safeDisplayText("undefined"), QUICK_FACTS_EMPTY);
  assert.equal(
    formatQuickFactCurrency(Number.NaN, (amount) => `US$${amount}`),
    QUICK_FACTS_EMPTY
  );
  assert.equal(
    formatQuickFactCurrency(undefined, (amount) => `US$${amount}`),
    QUICK_FACTS_EMPTY
  );
  assert.equal(
    formatQuickFactCount(undefined, (value) => String(value)),
    QUICK_FACTS_EMPTY
  );
  assert.equal(topCategoryFromBreakdown([]), null);
  assert.equal(
    topCategoryFromBreakdown([{ category: "Dining", total: Number.NaN }]),
    null
  );
  assert.equal(newestUploadTimestamp([]), null);
  assert.equal(
    newestUploadTimestamp([{ uploaded_at: "not-a-date" }]),
    null
  );
});

test("quick facts pick the top category and newest upload", () => {
  assert.deepEqual(
    topCategoryFromBreakdown([
      { category: "Dining", total: 10 },
      { category: "Travel", total: 25 },
    ]),
    { category: "Travel", total: 25 }
  );
  assert.equal(
    newestUploadTimestamp([
      { uploaded_at: "2026-05-01T00:00:00+00:00" },
      { uploaded_at: "2026-05-16T09:30:00+00:00" },
    ]),
    "2026-05-16T09:30:00+00:00"
  );
  assert.equal(
    formatQuickFactCurrency(-55.35, (amount) => `US$${amount}`),
    "US$-55.35"
  );
});

test("filtered transaction count uses coverage and never returns NaN", () => {
  const total = 1649;
  for (const matches of [1, 7, 823, 1649]) {
    assert.equal(filteredTransactionCount(matches / total, total), matches);
  }
  assert.equal(filteredTransactionCount(0, total), 0);
  assert.equal(filteredTransactionCount(undefined, undefined), 0);
  assert.equal(filteredTransactionCount(Number.NaN, total), 0);
  assert.equal(filteredTransactionCount(1, Number.NaN), 0);
  assert.equal(filteredTransactionCount(0, 0), 0);
});
