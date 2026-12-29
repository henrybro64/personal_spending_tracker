import { expect, test, type Page } from "@playwright/test";

import {
  mockCategoryPaletteDashboard,
  mockDashboardData,
  mockEmptyDashboardData,
  mockFilteredCountDashboard,
  mockReviewDashboard,
} from "./support/dashboard";
import { countGridColumns, expectGridColumns } from "./support/layout";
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

async function expectPreviewAppearanceSurvivesReload(
  page: Page,
  radioName: "Fluent dark (preview)" | "Fluent light (preview)",
  appearance: "fluent-dark" | "fluent-light",
  background: string
) {
  await openSettings(page);
  await page.getByRole("radio", { name: radioName }).check();
  await expect(page.locator("html")).toHaveAttribute(
    "data-appearance",
    appearance
  );
  await expect
    .poll(async () =>
      page.evaluate(() => getComputedStyle(document.body).backgroundColor)
    )
    .toBe(background);

  await page.reload();
  await expect(page.getByTestId("settings-appearance")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute(
    "data-appearance",
    appearance
  );
  await expect(page.getByRole("radio", { name: radioName })).toBeChecked();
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
  await expectPreviewAppearanceSurvivesReload(
    page,
    "Fluent dark (preview)",
    "fluent-dark",
    "rgb(31, 31, 31)"
  );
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
  await expectPreviewAppearanceSurvivesReload(
    page,
    "Fluent light (preview)",
    "fluent-light",
    "rgb(245, 245, 245)"
  );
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
  await expect(page.getByRole("link", { name: "Add spending" })).toBeVisible();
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

test("Quick facts Transactions count follows search filters", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.localStorage.setItem("spending-tracker-appearance", "fluent-dark");
  });
  await mockAuthenticatedSession(page);
  await mockFilteredCountDashboard(page);
  await page.goto("/");
  const facts = page.getByTestId("dashboard-quick-facts");
  const transactionCount = facts
    .getByText("Transactions", { exact: true })
    .locator("xpath=following-sibling::*[1]");
  await expect(transactionCount).toHaveText("1,649");

  await page.getByPlaceholder("Merchant, category, date, amount").fill("OPENAI");
  await expect(transactionCount).toHaveText("7");

  await page.getByPlaceholder("Merchant, category, date, amount").fill("none");
  await expect(transactionCount).toHaveText("0");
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

const reviewWidths = [1440, 1280, 1024, 768, 390] as const;

async function openReviewDashboard(page: Page) {
  await page.addInitScript(() => {
    window.localStorage.setItem("spending-tracker-appearance", "fluent-dark");
  });
  await mockAuthenticatedSession(page);
  await mockReviewDashboard(page);
  await page.goto("/");
  await expect(page.getByTestId("dashboard-metric-grid")).toBeVisible();
}

async function expectBoxInside(
  inner: { x: number; y: number; width: number; height: number },
  outer: { x: number; y: number; width: number; height: number }
) {
  expect(inner.x).toBeGreaterThanOrEqual(outer.x - 0.5);
  expect(inner.y).toBeGreaterThanOrEqual(outer.y - 0.5);
  expect(inner.x + inner.width).toBeLessThanOrEqual(outer.x + outer.width + 0.5);
  expect(inner.y + inner.height).toBeLessThanOrEqual(outer.y + outer.height + 0.5);
}

test("preview metric amounts stay inside their cards at review widths", async ({
  page,
}) => {
  await openReviewDashboard(page);

  for (const currency of ["USD", "TWD"] as const) {
    if (currency === "TWD") {
      await page.getByRole("switch", { name: "Display currency" }).click();
      await expect(page.getByText("NT$16,054,332.80").first()).toBeVisible();
    } else {
      await expect(page.getByText("US$16,054,332.80").first()).toBeVisible();
    }

    const spendLabel = currency === "TWD" ? "NT$501,697.90" : "US$501,697.90";
    const refundLabel = currency === "TWD" ? "NT$16,054,332.80" : "US$16,054,332.80";

    for (const width of reviewWidths) {
      await page.setViewportSize({ width, height: 900 });
      const grid = page.getByTestId("dashboard-metric-grid");
      await expect(grid).toBeVisible();
      if (width >= 1024 && width <= 1366) {
        await expect
          .poll(async () => countGridColumns(grid))
          .toBeGreaterThanOrEqual(2);
      }

      const cards = grid.locator(":scope > div");
      await expect(cards).toHaveCount(3);
      for (const amount of [spendLabel, refundLabel]) {
        const value = grid.getByText(amount, { exact: true }).first();
        await expect(value).toBeVisible();
        const card = value.locator("xpath=..");
        const valueBox = await value.boundingBox();
        const cardBox = await card.boundingBox();
        expect(valueBox && cardBox).toBeTruthy();
        await expectBoxInside(valueBox!, cardBox!);
        const overflow = await value.evaluate(
          (element) => element.scrollWidth > element.clientWidth + 1
        );
        expect(overflow).toBe(false);
        if (width === 390 || width === 768) {
          const fontSize = await value.evaluate((element) =>
            Number.parseFloat(getComputedStyle(element).fontSize)
          );
          expect(fontSize).toBeGreaterThanOrEqual(22);
        }
      }
    }
  }
});

test("preview category tags stay clear of the Amount column", async ({
  page,
}) => {
  await openReviewDashboard(page);

  for (const width of reviewWidths) {
    await page.setViewportSize({ width, height: 900 });
    for (const category of ["Shopping / Online Retail", "Bank Fees / Interest"]) {
      const row = page.getByRole("row").filter({ hasText: category });
      const tag = row.locator(".fui-Tag");
      const amountCell = row.locator("td").nth(3);
      await expect(tag).toBeVisible();
      const tagBox = await tag.boundingBox();
      const amountBox = await amountCell.boundingBox();
      expect(tagBox && amountBox).toBeTruthy();
      expect(tagBox!.x + tagBox!.width).toBeLessThanOrEqual(amountBox!.x + 0.5);
      await expect(tag).toHaveAttribute("title", category);
      if (width === 390) {
        const brokenWord = await tag.evaluate((element) => {
          const textElement =
            element.querySelector(".fui-Tag__primaryText") ?? element;
          const text = textElement.textContent ?? "";
          const node = textElement.firstChild;
          if (!node || node.nodeType !== Node.TEXT_NODE) {
            return "missing-text";
          }
          const words = text.split(/[\s/]+/).filter(Boolean);
          for (const word of words) {
            const start = text.indexOf(word);
            const range = document.createRange();
            range.setStart(node, start);
            range.setEnd(node, start + word.length);
            const tops = new Set(
              [...range.getClientRects()].map((rect) => Math.round(rect.top))
            );
            if (tops.size > 1) {
              return word;
            }
          }
          return null;
        });
        expect(brokenWord).toBeNull();
      }
    }
  }
});

test("opening the Fluent dark dashboard logs no legacyBehavior console error", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" && message.text().includes("legacyBehavior")) {
      errors.push(message.text());
    }
  });
  page.on("pageerror", (error) => {
    if (error.message.includes("legacyBehavior")) {
      errors.push(error.message);
    }
  });
  await openPreviewDashboard(page);
  expect(errors).toEqual([]);
});

test("preview title actions are single links with one Tab stop", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await openPreviewDashboard(page);
  const addSpending = page.getByRole("link", { name: "Add spending" });
  const batchImport = page.getByRole("link", { name: "Batch import" });
  const home = page.getByTestId("dashboard-breadcrumb").getByRole("link", {
    name: "Personal Spending Tracker",
  });
  await expect(addSpending).toHaveAttribute("href", "/data-entry");
  await expect(batchImport).toHaveAttribute("href", "/batch-review");
  await expect(home).toHaveAttribute("href", "/");
  await expect(addSpending.locator("button")).toHaveCount(0);
  await expect(batchImport.locator("button")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add spending" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Batch import" })).toHaveCount(0);

  await addSpending.focus();
  await expect(addSpending).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(addSpending).not.toBeFocused();
  await expect(batchImport).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(batchImport).not.toBeFocused();

  await home.focus();
  await expect(home).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(home).not.toBeFocused();

  await expectClientNavigation(page, /\/data-entry$/, async () => {
    await addSpending.click();
  });

  await page.goBack();
  await expect(page.getByTestId("dashboard-breadcrumb")).toBeVisible();
  await expectClientNavigation(page, /\/batch-review$/, async () => {
    await page.getByRole("link", { name: "Batch import" }).click();
  });

  await page.goBack();
  await expect(page.getByTestId("dashboard-breadcrumb")).toBeVisible();
  await page.getByRole("link", { name: "Add spending" }).click();
  await expect(page).toHaveURL(/\/data-entry$/, { timeout: 30_000 });
  await page.goBack();
  await expect(page.getByTestId("dashboard-breadcrumb")).toBeVisible();
  await expectClientNavigation(page, /\/$/, async () => {
    await page
      .getByTestId("dashboard-breadcrumb")
      .getByRole("link", { name: "Personal Spending Tracker" })
      .click();
  });
});

async function expectClientNavigation(
  page: Page,
  url: RegExp,
  navigate: () => Promise<void>
) {
  await page.evaluate(() => {
    (window as Window & { __pstClientNav?: boolean }).__pstClientNav = true;
  });
  await navigate();
  await expect(page).toHaveURL(url, { timeout: 30_000 });
  expect(
    await page.evaluate(
      () => (window as Window & { __pstClientNav?: boolean }).__pstClientNav
    )
  ).toBe(true);
}

async function tabUntilFocused(
  page: Page,
  locator: ReturnType<Page["getByRole"]>,
  maxTabs = 80
) {
  for (let step = 0; step < maxTabs; step += 1) {
    if (await locator.evaluate((element) => element === document.activeElement)) {
      return;
    }
    await page.keyboard.press("Tab");
  }
  throw new Error("Tab did not reach the expected control");
}

test("preview filter tags can be reached with Tab and dismissed with Enter", async ({
  page,
}) => {
  await openPreviewDashboard(page);
  const spendFilter = page.getByRole("button", { name: "Spend", exact: true });
  await tabUntilFocused(page, spendFilter);
  await page.keyboard.press("Enter");

  const facts = page.getByTestId("dashboard-quick-facts");
  const spendTag = facts.locator("button.fui-Tag").filter({ hasText: "Spend" });
  await expect(spendTag).toBeVisible();
  await expect(spendTag).toHaveAccessibleName("Clear Spend");

  await tabUntilFocused(page, spendTag);
  await expect(spendTag).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(spendTag).toHaveCount(0);
});

test("dismissing a Quick facts filter tag moves focus onward", async ({
  page,
}) => {
  await openPreviewDashboard(page);
  await page.getByRole("button", { name: "Spend" }).click();
  await page.getByPlaceholder("Merchant, category, date, amount").fill("OPENAI");
  const facts = page.getByTestId("dashboard-quick-facts");
  await expect(facts.getByText("OPENAI")).toBeVisible();

  const clearSpend = facts.getByRole("button", {
    name: "Clear Spend",
    exact: true,
  });
  await expect(clearSpend).toBeVisible();
  await expect(clearSpend).toHaveAccessibleName("Clear Spend");
  await clearSpend.click();
  await expect(facts.locator(".fui-Tag").filter({ hasText: "OPENAI" })).toBeFocused();

  await facts.getByRole("button", { name: "Clear OPENAI", exact: true }).click();
  await expect(
    facts.locator(".fui-Tag").filter({ hasText: "Past year" })
  ).toBeFocused();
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

// Lowest WCAG contrast between each element's own color and what is behind it.
async function lowestGraphicContrast(page: Page, selector: string) {
  const elements = page.locator(selector);
  await expect(elements.first()).toBeVisible();
  return elements.evaluateAll((nodes) => {
    const parse = (color: string) => (color.match(/[\d.]+/g) ?? []).map(Number);
    const luminance = (color: number[]) => {
      const [r, g, b] = color.slice(0, 3).map((channel) => {
        const value = channel / 255;
        return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const ratios = nodes.map((node) => {
      const own = luminance(parse(getComputedStyle(node).backgroundColor));
      let parent = node.parentElement;
      let behind = [255, 255, 255];
      while (parent) {
        const color = parse(getComputedStyle(parent).backgroundColor);
        if (color.length === 3) {
          behind = color;
          break;
        }
        parent = parent.parentElement;
      }
      const back = luminance(behind);
      return (Math.max(own, back) + 0.05) / (Math.min(own, back) + 0.05);
    });
    return Math.min(...ratios);
  });
}

for (const appearance of ["fluent-dark", "fluent-light"] as const) {
  test(`${appearance} chart colors reach 3:1 and dropdowns use the page font`, async ({
    page,
  }) => {
    await page.addInitScript((value) => {
      window.localStorage.setItem("spending-tracker-appearance", value);
    }, appearance);
    await mockAuthenticatedSession(page);
    await mockCategoryPaletteDashboard(page);
    await page.goto("/");

    const dots = '.fui-Tag span[aria-hidden="true"]:empty';
    const bars = '[data-testid="merchant-bar"]';
    await expect(page.locator(bars)).toHaveCount(7);
    expect(await lowestGraphicContrast(page, dots)).toBeGreaterThanOrEqual(3);
    expect(await lowestGraphicContrast(page, bars)).toBeGreaterThanOrEqual(3);

    const normalBar = await page
      .locator(bars)
      .first()
      .evaluate((node) => getComputedStyle(node).backgroundColor);
    await page
      .getByRole("complementary")
      .getByRole("button", { name: "MERCHANT 1" })
      .click();
    await expect(page.locator(bars).first()).not.toHaveCSS(
      "background-color",
      normalBar
    );
    expect(await lowestGraphicContrast(page, bars)).toBeGreaterThanOrEqual(3);

    const fonts = await page
      .locator("select")
      .evaluateAll((nodes) => nodes.map((node) => getComputedStyle(node).fontFamily));
    expect(fonts.length).toBeGreaterThan(0);
    for (const font of fonts) {
      expect(font).toContain("Segoe UI");
    }
  });
}
