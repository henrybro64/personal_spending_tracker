import { expect, test, type Page } from "@playwright/test";

import {
  mockDashboardData,
  mockEmptyDashboardData,
} from "./support/dashboard";
import { expectGridColumns } from "./support/layout";
import { mockAuthenticatedSession } from "./support/session";

declare global {
  interface Window {
    __pstProviderBackgrounds?: string[];
  }
}

const settingsPayload = {
  selected_provider: "openai",
  privacy_notice: "Keys stay on this server.",
  providers: [
    {
      provider: "openai",
      display_name: "OpenAI",
      configured: true,
      selected: true,
      masked_api_key: "••••1234",
      model: "gpt-4.1",
      created_at: "2026-09-01T00:00:00+00:00",
      updated_at: "2026-09-01T00:00:00+00:00",
    },
  ],
};

async function mockSettings(page: Page) {
  await mockAuthenticatedSession(page);
  await page.route("**/api/ai/settings", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(settingsPayload),
    });
  });
}

async function openSettings(page: Page) {
  await mockSettings(page);
  await page.goto("/settings");
  await expect(page.getByTestId("settings-appearance")).toBeVisible();
}

test("default appearance is Classic", async ({ page }) => {
  await mockAuthenticatedSession(page);
  await mockDashboardData(page);
  await page.goto("/");
  await expect(page.getByText("Spending Overview")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-appearance", "classic");
  await expect(page.getByTestId("dashboard-breadcrumb")).toHaveCount(0);
  await expect(page.getByTestId("dashboard-quick-facts")).toHaveCount(0);
  await expect(page.getByText("Overview report")).toBeVisible();
});

test("Settings switches to Fluent dark and the choice survives reload", async ({
  page,
}) => {
  await openSettings(page);
  await page.getByRole("radio", { name: "Fluent dark (preview)" }).check();
  await expect(page.locator("html")).toHaveAttribute(
    "data-appearance",
    "fluent-dark"
  );
  await expect
    .poll(async () =>
      page.evaluate(() => getComputedStyle(document.body).backgroundColor)
    )
    .toBe("rgb(31, 31, 31)");

  await page.reload();
  await expect(page.getByTestId("settings-appearance")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute(
    "data-appearance",
    "fluent-dark"
  );
  await expect(
    page.getByRole("radio", { name: "Fluent dark (preview)" })
  ).toBeChecked();
});

test("Fluent dark reload does not paint a Classic provider frame", async ({
  page,
}) => {
  await mockSettings(page);
  await page.addInitScript(() => {
    window.localStorage.setItem("spending-tracker-appearance", "fluent-dark");
    const seen: string[] = [];
    window.__pstProviderBackgrounds = seen;
    const sample = () => {
      const provider = document.querySelector(
        ".fui-FluentProvider:not([data-portal-node])"
      );
      if (provider) {
        seen.push(getComputedStyle(provider).backgroundColor);
      }
    };
    const start = () => {
      if (!document.documentElement) {
        requestAnimationFrame(start);
        return;
      }
      const observer = new MutationObserver(sample);
      observer.observe(document.documentElement, {
        childList: true,
        subtree: true,
        attributes: true,
      });
      const tick = () => {
        sample();
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };
    start();
  });

  await page.goto("/settings");
  await expect(page.getByTestId("settings-appearance")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute(
    "data-appearance",
    "fluent-dark"
  );

  const backgrounds = await page.evaluate(
    () => window.__pstProviderBackgrounds ?? []
  );
  expect(backgrounds.length).toBeGreaterThan(0);
  expect(backgrounds).not.toContain("rgb(243, 242, 241)");
  await expect
    .poll(async () =>
      page
        .locator(".fui-FluentProvider:not([data-portal-node])")
        .evaluate((element) => getComputedStyle(element).backgroundColor)
    )
    .toBe("rgb(31, 31, 31)");
});

test("Settings switches to Fluent light and the choice survives reload", async ({
  page,
}) => {
  await openSettings(page);
  await page.getByRole("radio", { name: "Fluent light (preview)" }).check();
  await expect(page.locator("html")).toHaveAttribute(
    "data-appearance",
    "fluent-light"
  );
  await expect
    .poll(async () =>
      page.evaluate(() => getComputedStyle(document.body).backgroundColor)
    )
    .toBe("rgb(245, 245, 245)");

  await page.reload();
  await expect(page.getByTestId("settings-appearance")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute(
    "data-appearance",
    "fluent-light"
  );
  await expect(
    page.getByRole("radio", { name: "Fluent light (preview)" })
  ).toBeChecked();
});

test("Settings can switch back to Classic", async ({ page }) => {
  await openSettings(page);
  await page.getByRole("radio", { name: "Fluent dark (preview)" }).check();
  await expect(page.locator("html")).toHaveAttribute(
    "data-appearance",
    "fluent-dark"
  );

  await page.getByRole("radio", { name: "Classic" }).check();
  await expect(page.locator("html")).toHaveAttribute("data-appearance", "classic");
  await expect
    .poll(async () =>
      page.evaluate(() => getComputedStyle(document.body).backgroundColor)
    )
    .toBe("rgb(62, 163, 165)");
  await expect(page.getByRole("radio", { name: "Classic" })).toBeChecked();
});

async function openPreviewDashboard(
  page: Page,
  appearance: "fluent-dark" | "fluent-light" = "fluent-dark"
) {
  await page.addInitScript((value) => {
    if (!window.localStorage.getItem("spending-tracker-appearance")) {
      window.localStorage.setItem("spending-tracker-appearance", value);
    }
  }, appearance);
  await mockAuthenticatedSession(page);
  await mockDashboardData(page);
  await page.goto("/");
  await expect(page.getByTestId("dashboard-breadcrumb")).toBeVisible();
  await expect(page.getByTestId("dashboard-quick-facts")).toBeVisible();
}

test("Fluent dark dashboard shows the pilot layout and mocked Quick facts", async ({
  page,
}) => {
  await openPreviewDashboard(page);
  await expect(page.getByTestId("dashboard-title-row")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add spending" })).toBeVisible();
  await expect(page.getByText("Overview report")).toHaveCount(0);
  await expect(page.getByText("Spending by category")).toBeVisible();
  await expect(
    page.getByText(
      "Dashboard cards and charts use US$ (USD) as the display currency. USD and TWD are converted for comparison. Other currencies need an exchange rate into TWD before they join these totals."
    )
  ).toBeVisible();

  const facts = page.getByTestId("dashboard-quick-facts");
  await expect(facts.getByText("-US$55.35")).toBeVisible();
  await expect(facts.getByText("US$44.65 / US$100.00")).toBeVisible();
  await expect(facts.getByText("US$4,321.09")).toBeVisible();
  await expect(facts.getByText("Digital Services")).toBeVisible();
  await expect(facts.getByText("NaN")).toHaveCount(0);
  await expect(facts.getByText("undefined")).toHaveCount(0);

  const currencySwitch = page.getByRole("switch", { name: "Display currency" });
  await currencySwitch.click();
  await expect(currencySwitch).toBeChecked();
});

test("Quick facts sit right of the metrics at 1440px and above them at 1024px and 768px", async ({
  page,
}) => {
  await openPreviewDashboard(page);

  await page.setViewportSize({ width: 1440, height: 900 });
  await expectGridColumns(page.getByTestId("dashboard-shell"), 2);
  const facts1440 = await page.getByTestId("dashboard-quick-facts").boundingBox();
  const metrics1440 = await page
    .getByTestId("dashboard-metric-grid")
    .boundingBox();
  expect(facts1440 && metrics1440).toBeTruthy();
  expect(facts1440!.x).toBeGreaterThan(metrics1440!.x + metrics1440!.width - 1);

  for (const width of [1024, 768]) {
    await page.setViewportSize({ width, height: 900 });
    await expectGridColumns(
      page.getByTestId("dashboard-shell"),
      width >= 960 ? 2 : 1
    );
    const facts = await page.getByTestId("dashboard-quick-facts").boundingBox();
    const metrics = await page
      .getByTestId("dashboard-metric-grid")
      .boundingBox();
    expect(facts && metrics).toBeTruthy();
    expect(facts!.y + facts!.height).toBeLessThanOrEqual(metrics!.y + 1);
  }
});

test("switching back to Classic restores the original dashboard layout", async ({
  page,
}) => {
  await openPreviewDashboard(page);
  await mockSettings(page);
  await page.goto("/settings");
  await expect(page.getByTestId("settings-appearance")).toBeVisible();
  await page.getByRole("radio", { name: "Classic" }).check();
  await mockDashboardData(page);
  await page.goto("/");
  await expect(page.getByText("Overview report")).toBeVisible();
  await expect(page.getByTestId("dashboard-breadcrumb")).toHaveCount(0);
  await expect(page.getByTestId("dashboard-quick-facts")).toHaveCount(0);
});

test("preview recovery card still appears while the dashboard is loading", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.localStorage.setItem("spending-tracker-appearance", "fluent-dark");
  });
  await mockAuthenticatedSession(page);
  await page.route("**/api/uploads/recent?limit=6", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ uploads: [] }),
    });
  });
  let releaseDashboard: (() => void) | undefined;
  const dashboardHeld = new Promise<void>((resolve) => {
    releaseDashboard = resolve;
  });
  await page.route("**/api/dashboard/view**", async (route) => {
    await dashboardHeld;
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
        },
        sorted_transactions: [],
        merchant_breakdown: [],
        category_breakdown: [],
        date_breakdown: [],
        metrics: {
          selection_net: 0,
          selection_spend: 0,
          selection_refunds: 0,
          selection_average: 0,
          model_total_in_active_currency: 0,
        },
      }),
    });
  });

  await page.goto("/");
  await expect(page.getByTestId("dashboard-initial-recovery")).toBeVisible();
  const facts = page.getByTestId("dashboard-quick-facts");
  await expect(facts).toBeVisible();
  await expect(facts.getByText("NaN")).toHaveCount(0);
  await expect(facts.getByText("undefined")).toHaveCount(0);
  releaseDashboard?.();
  await expect(page.getByTestId("dashboard-metric-grid")).toBeVisible();
});

test("empty preview dashboard Quick facts stay free of NaN and undefined", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.localStorage.setItem("spending-tracker-appearance", "fluent-dark");
  });
  await mockAuthenticatedSession(page);
  await mockEmptyDashboardData(page);
  await page.goto("/");
  const facts = page.getByTestId("dashboard-quick-facts");
  await expect(facts).toBeVisible();
  await expect(facts.getByText("US$0.00").first()).toBeVisible();
  await expect(facts.getByText("NaN")).toHaveCount(0);
  await expect(facts.getByText("undefined")).toHaveCount(0);
});

test("blocked localStorage keeps Classic without errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => {
    errors.push(error.message);
  });
  await page.addInitScript(() => {
    const originalGet = Storage.prototype.getItem;
    const originalSet = Storage.prototype.setItem;
    Storage.prototype.getItem = function (key) {
      if (key === "spending-tracker-appearance") {
        throw new Error("blocked");
      }
      return originalGet.call(this, key);
    };
    Storage.prototype.setItem = function (key, value) {
      if (key === "spending-tracker-appearance") {
        throw new Error("blocked");
      }
      return originalSet.call(this, key, value);
    };
  });

  await mockAuthenticatedSession(page);
  await mockDashboardData(page);
  await page.goto("/");
  await expect(page.getByText("Spending Overview")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-appearance", "classic");
  expect(errors).toEqual([]);
});
