import type { Page } from "@playwright/test";

type DashboardCurrency = "USD" | "TWD";

type DashboardViewOverrides = {
  active_currency?: DashboardCurrency;
  summary?: Partial<{
    total_spending: number;
    number_of_transactions: number;
    average_transaction_amount: number;
    number_of_statements: number;
    unconverted_transaction_count: number;
    statement_count_scope: "all_time";
  }>;
  unconverted_transactions?: unknown[];
  sorted_transactions?: unknown[];
  merchant_breakdown?: unknown[];
  category_breakdown?: unknown[];
  date_breakdown?: unknown[];
  metrics?: Partial<{
    selection_net: number;
    selection_spend: number;
    selection_refunds: number;
    selection_average: number;
    upload_net: number;
    largest_transaction_amount: number;
    selection_coverage: number;
    model_total_in_active_currency: number;
  }>;
};

export function buildDashboardView(overrides: DashboardViewOverrides = {}) {
  return {
    active_currency: overrides.active_currency ?? "USD",
    summary: {
      total_spending: 0,
      number_of_transactions: 0,
      average_transaction_amount: 0,
      number_of_statements: 0,
      unconverted_transaction_count: 0,
      statement_count_scope: "all_time" as const,
      ...overrides.summary,
    },
    unconverted_transactions: overrides.unconverted_transactions ?? [],
    sorted_transactions: overrides.sorted_transactions ?? [],
    merchant_breakdown: overrides.merchant_breakdown ?? [],
    category_breakdown: overrides.category_breakdown ?? [],
    date_breakdown: overrides.date_breakdown ?? [],
    metrics: {
      selection_net: 0,
      selection_spend: 0,
      selection_refunds: 0,
      selection_average: 0,
      upload_net: 0,
      largest_transaction_amount: 0,
      selection_coverage: 0,
      model_total_in_active_currency: 0,
      ...overrides.metrics,
    },
  };
}

async function mockUploads(page: Page, uploads: unknown[]) {
  await page.route("**/api/uploads/recent?limit=6", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ uploads }),
    });
  });
}

async function mockDashboardView(
  page: Page,
  bodyForRequest: (requestUrl: string) => unknown
) {
  await page.route("**/api/dashboard/view**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(bodyForRequest(route.request().url())),
    });
  });
}

export async function mockEmptyDashboardData(page: Page) {
  await mockUploads(page, []);
  await mockDashboardView(page, () => buildDashboardView());
}

export async function mockDashboardData(page: Page) {
  await mockUploads(page, [
    {
      file_name: "sample.pdf",
      display_name: "Sample Statement.pdf",
      transaction_count: 4,
      total_amount: 44.65,
      currency_totals: [],
      uploaded_at: "2026-05-16T09:30:00+00:00",
      parse_status: "parsed",
    },
  ]);
  await mockDashboardView(page, () =>
    buildDashboardView({
      summary: {
        total_spending: 732.4,
        number_of_transactions: 4,
        average_transaction_amount: 183.1,
        number_of_statements: 2,
      },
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
      merchant_breakdown: [
        { merchant: "OPENAI API", total: 20, abs_total: 20 },
      ],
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
    })
  );
}

export async function mockReviewDashboard(page: Page) {
  await mockUploads(page, []);
  await mockDashboardView(page, (requestUrl) => {
    const currency =
      new URL(requestUrl).searchParams.get("currency") === "TWD" ? "TWD" : "USD";
    return buildDashboardView({
      active_currency: currency,
      summary: {
        total_spending: 501697.9,
        number_of_transactions: 2,
        average_transaction_amount: 250848.95,
        number_of_statements: 2,
      },
      sorted_transactions: [
        {
          date: "2025-04-21",
          merchant: "ONLINE SHOP",
          amount: 20,
          category: "Shopping / Online Retail",
          currency,
          original_amount: 20,
          original_currency: currency,
          display_amount: 20,
          display_currency: currency,
          is_converted: false,
        },
        {
          date: "2025-04-20",
          merchant: "BANK",
          amount: 5,
          category: "Bank Fees / Interest",
          currency,
          original_amount: 5,
          original_currency: currency,
          display_amount: 5,
          display_currency: currency,
          is_converted: false,
        },
      ],
      merchant_breakdown: [
        { merchant: "ONLINE SHOP", total: 20, abs_total: 20 },
        { merchant: "BANK", total: 5, abs_total: 5 },
      ],
      category_breakdown: [
        { category: "Shopping / Online Retail", total: 20, share: 0.8 },
        { category: "Bank Fees / Interest", total: 5, share: 0.2 },
      ],
      date_breakdown: [
        { date: "2025-04-20", total: 5, abs_total: 5 },
        { date: "2025-04-21", total: 20, abs_total: 20 },
      ],
      metrics: {
        selection_net: 501697.9,
        selection_spend: 501697.9,
        selection_refunds: 16054332.8,
        selection_average: 250848.95,
        upload_net: 501697.9,
        largest_transaction_amount: 501697.9,
        selection_coverage: 1,
        model_total_in_active_currency: 501697.9,
      },
    });
  });
}

export async function mockFilteredCountDashboard(page: Page) {
  await mockUploads(page, []);
  await mockDashboardView(page, (requestUrl) => {
    const search = new URL(requestUrl).searchParams.get("search") ?? "";
    const matches = search === "none" ? 0 : search ? 7 : 1649;
    return buildDashboardView({
      summary: {
        total_spending: 1649,
        number_of_transactions: 1649,
        average_transaction_amount: 1,
        number_of_statements: 2,
      },
      metrics: {
        selection_net: matches,
        selection_spend: matches,
        selection_refunds: 0,
        selection_average: matches === 0 ? 0 : 1,
        selection_coverage: matches / 1649,
        model_total_in_active_currency: 1649,
      },
    });
  });
}

// Seven categories, so every palette color is on the page.
export async function mockCategoryPaletteDashboard(page: Page) {
  const numbers = [1, 2, 3, 4, 5, 6, 7];
  await mockUploads(page, []);
  await mockDashboardView(page, () =>
    buildDashboardView({
      merchant_breakdown: numbers.map((n) => ({
        merchant: `MERCHANT ${n}`,
        total: 100 - n,
        abs_total: 100 - n,
      })),
      category_breakdown: numbers.map((n) => ({
        category: `Category ${n}`,
        total: 100 - n,
        share: 1 / 7,
      })),
    })
  );
}
