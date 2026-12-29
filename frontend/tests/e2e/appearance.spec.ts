import { expect, test, type Page } from "@playwright/test";

import { mockDashboardData } from "./support/dashboard";
import { mockAuthenticatedSession } from "./support/session";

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
    const seen = [];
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
