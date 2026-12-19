import { expect, test } from "@playwright/test";

test("teacher assigns targeted practice; the student sees it, plus who viewed their data", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("radio", { name: "Demo" }).click();
  await page.getByLabel("Teacher demo password").fill("teacher-demo");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("button", { name: /Seed synthetic class/ }).click();
  await expect(page.getByText(/Synthetic history written through the engine/)).toBeVisible({ timeout: 60_000 });

  const row = page.getByRole("row").filter({ hasText: "Adding denominators" }).first();
  await row.getByRole("button", { name: "Assign" }).click();
  await expect(row.getByText("Assigned")).toBeVisible();
  await page.getByRole("button", { name: /Sign out/ }).click();

  await page.getByRole("radio", { name: "Demo" }).click();
  await page.getByRole("button", { name: /Arjun Das/ }).click();
  const onboarding = page.getByRole("heading", { name: "Education level" });
  await expect(onboarding.or(page.getByText("Assigned to you", { exact: true }))).toBeVisible({ timeout: 20_000 });
  if (await onboarding.isVisible()) {
    await page.getByRole("button", { name: /School student/ }).click();
    for (let i = 0; i < 5; i++) {
      if (i === 2) await page.getByRole("button", { name: /Mathematics/ }).click();
      await page.getByRole("button", { name: "Continue" }).click();
    }
    await page.getByRole("button", { name: "Finish" }).click();
    await page.waitForURL(/\/$/);
  }
  await expect(page.getByRole("heading", { name: "Assigned to you" })).toBeVisible();
  await expect(page.locator("li:visible", { hasText: "Ms. Sen" }).first()).toBeVisible();
  await expect(page.getByRole("group", { name: /Learning map/ })).toBeVisible();
  await page.getByRole("group", { name: /Learning map/ }).getByRole("button", { name: /^M01 .*:/ }).click();
  await expect(page.getByRole("dialog", { name: /Adding denominators/ })).toBeVisible();

  await page.goto("/settings");
  await expect(page.getByText("Who viewed my data")).toBeVisible();
  await expect(page.getByText(/Ms\. Sen viewed your class dashboard/).first()).toBeVisible();
  const toggle = page.getByRole("switch", { name: /Share my interests/ });
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "true");
});
