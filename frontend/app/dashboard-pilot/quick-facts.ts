export const QUICK_FACTS_EMPTY = "—";

export function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function safeDisplayText(value: unknown): string {
  if (typeof value !== "string") {
    return QUICK_FACTS_EMPTY;
  }
  const trimmed = value.trim();
  if (
    !trimmed ||
    trimmed === "NaN" ||
    trimmed === "undefined" ||
    trimmed === "null"
  ) {
    return QUICK_FACTS_EMPTY;
  }
  return trimmed;
}

export function formatQuickFactCurrency(
  value: unknown,
  formatCurrency: (amount: number) => string
): string {
  if (!isFiniteNumber(value)) {
    return QUICK_FACTS_EMPTY;
  }
  return safeDisplayText(formatCurrency(value));
}

export function formatQuickFactCount(
  value: unknown,
  formatCount: (count: number) => string
): string {
  if (!isFiniteNumber(value)) {
    return QUICK_FACTS_EMPTY;
  }
  return safeDisplayText(formatCount(value));
}

export function filteredTransactionCount(
  selectionCoverage: unknown,
  numberOfTransactions: unknown
): number {
  if (
    !isFiniteNumber(selectionCoverage) ||
    !isFiniteNumber(numberOfTransactions) ||
    selectionCoverage <= 0 ||
    numberOfTransactions <= 0
  ) {
    return 0;
  }
  const count = Math.round(selectionCoverage * numberOfTransactions);
  return Number.isFinite(count) ? count : 0;
}

export function topCategoryFromBreakdown(
  breakdown:
    | Array<{ category?: unknown; total?: unknown }>
    | null
    | undefined
): { category: string; total: number } | null {
  if (!breakdown || breakdown.length === 0) {
    return null;
  }
  let best: { category: string; total: number } | null = null;
  for (const item of breakdown) {
    if (typeof item.category !== "string" || !item.category.trim()) {
      continue;
    }
    if (!isFiniteNumber(item.total)) {
      continue;
    }
    if (!best || item.total > best.total) {
      best = { category: item.category, total: item.total };
    }
  }
  return best;
}

export function newestUploadTimestamp(
  uploads: Array<{ uploaded_at?: unknown }> | null | undefined
): string | null {
  if (!uploads || uploads.length === 0) {
    return null;
  }
  let newest: string | null = null;
  let newestTime = Number.NEGATIVE_INFINITY;
  for (const upload of uploads) {
    if (typeof upload.uploaded_at !== "string") {
      continue;
    }
    const time = Date.parse(upload.uploaded_at);
    if (!Number.isFinite(time)) {
      continue;
    }
    if (time > newestTime) {
      newestTime = time;
      newest = upload.uploaded_at;
    }
  }
  return newest;
}
