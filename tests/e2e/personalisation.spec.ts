import { expect, test, type Page } from "@playwright/test";

const lcm = (x: number, y: number) => { const g = (a: number, b: number): number => (b ? g(b, a % b) : a); return (x / g(x, y)) * y; };
async function sumOnScreen(page: Page) {
  // The exhibit renders each fraction with an accessible "n over d" label.
  await page.locator("main [aria-label*=' over ']:visible").nth(1).waitFor();
  const labels = await page.locator("main [aria-label*=' over ']:visible").evaluateAll((els) => els.slice(0, 2).map((e) => e.getAttribute("aria-label")!));
  const [[a, b], [c, d]] = labels.map((l) => l.split(" over ").map(Number));
  return { a, b, c, d, label: labels.join(" + ") };
}
async function answerWithMethod(page: Page) {
  const q = await sumOnScreen(page);
  const L = lcm(q.b, q.d), x = (q.a * L) / q.b, y = (q.c * L) / q.d;
  await page.getByLabel("Your answer").fill(`${x + y}/${L}`);
  await page.getByLabel("How did you solve it?").fill(`${q.a}/${q.b} = ${x}/${L} and ${q.c}/${q.d} = ${y}/${L}, so ${x}/${L} + ${y}/${L} = ${x + y}/${L}`);
  await page.getByRole("button", { name: "Check my answer" }).click();
}

test("onboarding → personalised home → Change the theme keeps the same question", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("radio", { name: "Demo" }).click();
  await page.getByRole("button", { name: /Pooja Ghosh/ }).click();
  await page.waitForURL(/\/onboarding$/);
  await page.getByRole("button", { name: /School student/ }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Class 7", exact: true }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("button", { name: /Physics/ })).toBeDisabled(); // future subject, marked
  await page.getByRole("button", { name: /Mathematics/ }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Cricket", exact: true }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("button", { name: /हिन्दी/ })).toBeDisabled();
  await page.getByRole("button", { name: "Finish" }).click();

  await page.waitForURL(/\/$/);
  await expect(page.getByRole("heading", { name: "Pooja" })).toBeVisible();
  await expect(page.getByText(/Good (morning|afternoon|evening)/)).toBeVisible();

  await page.goto("/study");
  await page.getByRole("button", { name: "Adding fractions" }).click();
  await page.getByRole("button", { name: "Start session" }).click();
  const before = await sumOnScreen(page);
  const attemptsBefore = (await (await page.request.get("/api/insights")).json()).totalAttempts as number; // seeded class history may exist
  await expect(page.getByText(/Theme: Cricket/)).toBeVisible(); // interest used
  await page.getByRole("group", { name: "Change the theme" }).getByRole("button", { name: "Space" }).click();
  await expect(page.getByText(/Theme: Space/)).toBeVisible();
  expect((await sumOnScreen(page)).label).toBe(before.label); // same numbers, same answer
  await page.getByRole("group", { name: "Change the theme" }).getByRole("button", { name: "Exam format" }).click();
  await expect(page.getByText("Exam format", { exact: true }).first()).toBeVisible();
  expect((await sumOnScreen(page)).label).toBe(before.label);

  await answerWithMethod(page);
  await expect(page.getByRole("heading", { name: /Understanding verified/ })).toBeVisible();
  // Retheming wrote nothing: one attempt in memory.
  const insights = await page.request.get("/api/insights");
  expect((await insights.json()).totalAttempts).toBe(attemptsBefore + 1);
});

test("Transfer test: theme → new context → exam format", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("radio", { name: "Demo" }).click();
  await page.getByRole("button", { name: /Pooja Ghosh/ }).click();
  await page.waitForURL(/\/$/);
  await page.goto("/transfer");
  await page.getByRole("button", { name: /Start with/ }).click();
  for (const next of ["Next stage", "Next stage", "See transfer report"]) {
    await answerWithMethod(page);
    await expect(page.getByRole("heading", { name: /Understanding verified/ })).toBeVisible();
    await page.getByRole("button", { name: next }).click();
  }
  await expect(page.getByText(/Transfer confirmed/)).toBeVisible();
});

test("placement: seeded cohort, evidence-driven start, coordinator view without hobbies", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("radio", { name: "Demo" }).click();
  await page.getByLabel("Teacher demo password").fill("teacher-demo");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("button", { name: /Seed synthetic class/ }).click();
  await expect(page.getByText(/Synthetic history written through the engine/)).toBeVisible({ timeout: 60_000 });
  await page.getByRole("radio", { name: /B\.Tech 2027/ }).click();
  await expect(page.getByRole("heading", { name: "B.Tech 2027 · Placement cohort" })).toBeVisible();
  await expect(page.getByText("Vinit Chourasia")).toBeVisible();
  const coordinator = await page.locator("main").innerText();
  expect(coordinator).not.toMatch(/cricket|anime|gaming|football/i);
  expect(coordinator).not.toMatch(/\d\s*%/); // no readiness percentages
  await page.getByRole("button", { name: /Sign out/ }).click();
  await page.getByRole("radio", { name: "Demo" }).click();

  await page.getByRole("button", { name: /Vinit Chourasia/ }).click();
  await page.waitForURL(/\/$/);
  await expect(page.getByRole("heading", { name: "Vinit" })).toBeVisible();
  await expect(page.getByText(/Data Analyst preparation/)).toBeVisible();
  await page.getByRole("link", { name: "Placement Studio" }).first().click();
  await expect(page.getByRole("heading", { name: /JPMorgan Chase · Data Analyst/ })).toBeVisible();
  await page.getByRole("button", { name: "Start where my evidence points" }).click();
  await expect(page.getByText("Company-oriented practice")).toBeVisible();
  await page.getByRole("button", { name: "Why am I practising this?" }).click();
  await expect(page.locator("p.rounded-xl").filter({ hasText: /you|You/ }).first()).toBeVisible();
});
