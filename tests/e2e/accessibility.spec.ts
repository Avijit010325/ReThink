// Scans the main screens with axe. Any WCAG 2.2 A or AA violation fails the build.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const WCAG_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const PHONE = { width: 375, height: 812 };

async function expectNoViolations(page: Page, screen: string) {
  await page.locator("main").waitFor();
  await page.waitForLoadState("networkidle");
  // Guards against scanning a loading or blank screen.
  await expect(page.locator("main h1").first(), `${screen} has loaded`).toBeVisible();
  await page.waitForTimeout(700); // let entrance fades finish, so contrast is measured on the final colours
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG_AA_TAGS).analyze();
  const summary = violations.map((violation) => `${violation.id} at ${violation.nodes.map((node) => node.target.join(" ")).slice(0, 4).join(", ")}`);
  expect.soft(summary, screen).toEqual([]);
}

async function signIn(page: Page, student: string) {
  await page.goto("/");
  await page.getByRole("radio", { name: "Demo" }).click();
  await page.getByRole("button", { name: new RegExp(student) }).click();
  await page.getByRole("button", { name: /Sign out/ }).waitFor();
}

test("sign-in has no accessibility violations", async ({ page }) => {
  await page.goto("/");
  await expectNoViolations(page, "sign-in");
});

test("student screens have no accessibility violations, on desktop and phone", async ({ page }) => {
  test.setTimeout(240_000);
  await signIn(page, "Sneha Dutta");
  for (const path of ["/", "/study", "/practice", "/material", "/challenge", "/placement", "/memory", "/insights", "/progress", "/transfer", "/settings", "/onboarding"]) {
    await page.goto(path);
    await expectNoViolations(page, `${path} desktop`);
  }
  await page.setViewportSize(PHONE);
  for (const path of ["/", "/practice", "/material", "/memory"]) {
    await page.goto(path);
    await expectNoViolations(page, `${path} phone`);
  }
});

test("teacher screens have no accessibility violations", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/");
  await page.getByRole("radio", { name: "Demo" }).click();
  await page.getByLabel("Teacher demo password").fill("teacher-demo");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("button", { name: /Sign out/ }).waitFor();
  for (const path of ["/teacher", "/teacher/classes", "/compare", "/impact"]) {
    await page.goto(path);
    await expectNoViolations(page, path);
  }
});
