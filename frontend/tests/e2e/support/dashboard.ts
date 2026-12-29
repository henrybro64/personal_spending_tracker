import type { Page } from "@playwright/test";

export async function mockEmptyDashboardData(page: Page) {
  await page.route("**/api/uploads/recent?limit=6", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ uploads: [] }),
    });
  });

  await page.route("**/api/dashboard/view**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        active_currency: "USD",
        summary: {
          total_spending: 0,
          number_of_transactions: 0,
          average_transaction_amount: 0,
          number_of_statements: 0,
          unconverted_transaction_count: 0,
          statement_count_scope: "all_time",
        },
        unconverted_transactions: [],
        sorted_transactions: [],
        merchant_breakdown: [],
        category_breakdown: [],
        date_breakdown: [],
        metrics: {
          selection_net: 0,
          selection_spend: 0,
          selection_refunds: 0,
          selection_average: 0,
          upload_net: 0,
          largest_transaction_amount: 0,
          selection_coverage: 0,
          model_total_in_active_currency: 0,
        },
      }),
    });
  });
}

export async function mockDashboardData(page: Page) {
  await page.route("**/api/uploads/recent?limit=6", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        uploads: [
          {
            file_name: "sample.pdf",
            display_name: "Sample Statement.pdf",
            transaction_count: 4,
            total_amount: 44.65,
            currency_totals: [],
            uploaded_at: "2026-05-16T09:30:00+00:00",
            parse_status: "parsed",
          },
        ],
      }),
    });
  });

  await page.route("**/api/dashboard/view**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        active_currency: "USD",
        summary: {
          total_spending: 732.4,
          number_of_transactions: 4,
          average_transaction_amount: 183.1,
          number_of_statements: 2,
          unconverted_transaction_count: 0,
          statement_count_scope: "all_time",
        },
        unconverted_transactions: [],
        sorted_transactions: [
          {
            date: "2025-04-21",
            merchant: "OPENAI API",
            amount: 20,
            category: "Digital Services",
            currency: "USD",
            original_amount: 20,
            original_currency: "USD",
            display_amount: 20,
            display_currency: "USD",
            is_converted: false,
          },
        ],
        merchant_breakdown: [{ merchant: "OPENAI API", total: 20, abs_total: 20 }],
        category_breakdown: [
          { category: "Digital Services", total: 20, share: 1 },
        ],
        date_breakdown: [{ date: "2025-04-21", total: 20, abs_total: 20 }],
        metrics: {
          selection_net: -55.35,
          selection_spend: 44.65,
          selection_refunds: 100,
          selection_average: -13.8375,
          upload_net: -55.35,
          largest_transaction_amount: 100,
          selection_coverage: 1,
          model_total_in_active_currency: 4321.09,
        },
      }),
    });
  });
}
