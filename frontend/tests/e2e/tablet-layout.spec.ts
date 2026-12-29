import { expect, test, type Page } from "@playwright/test";

import { mockDashboardData } from "./support/dashboard";
import { countGridColumns, expectGridColumns } from "./support/layout";
import { mockAuthenticatedSession } from "./support/session";

async function mockTransactionsData(page: Page) {
  await page.route("**/api/transactions?range=all&limit=5000", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        transactions: [
          {
            id: 1,
            date: "2025-04-21",
            merchant: "OPENAI API",
            amount: 120,
            category: "Digital Services",
            currency: "USD",
          },
          {
            id: 2,
            date: "2025-04-20",
            merchant: "CITY REFUND",
            amount: -70,
            category: "Refunds & Credits",
            currency: "USD",
          },
          {
            id: 3,
            date: "2025-04-19",
            merchant: "UBER TRIP",
            amount: 605,
            category: "Transport",
            currency: "TWD",
          },
        ],
      }),
    });
  });
}

async function mockBatchReviewData(page: Page) {
  await page.route("**/api/batch-imports/latest", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        run: {
          id: 7,
          imported_at: "2026-05-17T10:00:00+00:00",
          statement_count: 2,
          transaction_count: 3,
          needs_review_count: 1,
          csv_output_path: "/app/batch/data/batch_transactions.csv",
          sqlite_output_path: "/app/batch/data/batch_imports.sqlite3",
          pdf_source_dir: "/app/batch/pdf",
          text_source_dir: "/app/batch/text",
        },
      }),
    });
  });

  await page.route("**/api/batch-imports/transactions**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        transactions: [
          {
            id: 12,
            import_run_id: 7,
            statement_file: "2026-01-29.pdf",
            bank: "AMEX",
            card_last4: "1001",
            transaction_date: "2026-01-08",
            posted_date: null,
            merchant_raw: "UNKNOWN MERCHANT",
            amount: 12.34,
            currency: "USD",
            transaction_type: "purchase",
            category: "Other Spending",
            exclude_from_spending: false,
            needs_review: true,
          },
        ],
      }),
    });
  });

  await page.route("**/api/batch-imports/digit-noise-pending-count**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ pending_count: 0 }),
    });
  });

  await page.route("**/api/batch-imports/needs-review-merchants**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        merchants: [
          {
            merchant_raw: "UNKNOWN MERCHANT",
            transaction_count: 1,
            sample_category: "Other Spending",
            sample_excluded: false,
            suggested_category: "Other Spending",
            can_auto_apply: false,
          },
        ],
      }),
    });
  });
}

async function mockAiSettings(page: Page) {
  await page.route("**/api/ai/settings", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        selected_provider: null,
        providers: [
          {
            provider: "openai",
            configured: false,
            model: "gpt-4.1-mini",
            has_api_key: false,
          },
          {
            provider: "anthropic",
            configured: false,
            model: "claude-sonnet-4-20250514",
            has_api_key: false,
          },
        ],
      }),
    });
  });
}

test("dashboard keeps the desktop shell on common iPad landscape widths", async ({ page }) => {
  await mockAuthenticatedSession(page);
  await mockDashboardData(page);

  for (const viewport of [
    { width: 1024, height: 768 },
    { width: 1180, height: 820 },
    { width: 1194, height: 834 },
    { width: 1366, height: 1024 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto("/");

    const shell = page.getByTestId("dashboard-shell");
    await expect(page.getByText("Spending by category")).toBeVisible();
    await expectGridColumns(shell, 2);

    const metricGrid = page.getByTestId("dashboard-metric-grid");
    await expect(metricGrid).toBeVisible();
    await expect.poll(async () => countGridColumns(metricGrid)).toBeGreaterThanOrEqual(2);
  }
});

test("dashboard stacks the shell on iPad portrait widths", async ({ page }) => {
  await mockAuthenticatedSession(page);
  await mockDashboardData(page);
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto("/");

  await expectGridColumns(page.getByTestId("dashboard-shell"), 1);
});

test("data-entry keeps a two-column manual form on iPad landscape", async ({ page }) => {
  await mockAuthenticatedSession(page);
  await page.setViewportSize({ width: 1024, height: 768 });

  await page.goto("/data-entry");

  const shell = page.getByTestId("data-entry-shell");
  const manualGrid = page.getByTestId("manual-entry-primary-grid");

  await expect(page.getByRole("button", { name: "Add spending" })).toBeVisible();
  await expectGridColumns(shell, 2);
  await expectGridColumns(manualGrid, 2);
});

test("transactions and batch review remain readable on 1024px tablet landscape", async ({
  page,
}) => {
  await mockAuthenticatedSession(page);
  await mockTransactionsData(page);
  await mockBatchReviewData(page);
  await page.setViewportSize({ width: 1024, height: 768 });

  await page.goto("/transactions");
  await expect(page.getByText("Original amount")).toBeVisible();
  await expectGridColumns(page.getByTestId("transactions-shell"), 2);

  await page.goto("/batch-review");
  await expect(page.getByRole("table", { name: "Batch import review queue" })).toBeVisible();
  await expectGridColumns(page.getByTestId("batch-review-shell"), 2);
});

test("settings and ai insights keep the tablet landscape shell", async ({ page }) => {
  await mockAuthenticatedSession(page);
  await mockAiSettings(page);
  await page.setViewportSize({ width: 1024, height: 768 });

  await page.goto("/settings");
  await expectGridColumns(page.getByTestId("settings-shell"), 2);

  await page.goto("/ai-insights");
  await expectGridColumns(page.getByTestId("ai-insights-shell"), 2);
});
