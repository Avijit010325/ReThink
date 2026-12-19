import { expect, test, type Page } from "@playwright/test";

const lcm = (x: number, y: number) => { const g = (a: number, b: number): number => (b ? g(b, a % b) : a); return (x / g(x, y)) * y; };

async function readQuestion(page: Page) {
  const label = await page.locator("[aria-label*=' + ']").first().getAttribute("aria-label");
  const m = label!.match(/(\d+)\/(\d+) \+ (\d+)\/(\d+)/)!;
  return { a: +m[1], b: +m[2], c: +m[3], d: +m[4] };
}
const right = (q: { a: number; b: number; c: number; d: number }) => { const L = lcm(q.b, q.d); return { L, x: (q.a * L) / q.b, y: (q.c * L) / q.d }; };

async function signInStudent(page: Page, name: string) {
  await page.goto("/");
  await page.getByRole("radio", { name: "Demo" }).click();
  await page.getByRole("button", { name: new RegExp(name) }).click();
  // A new student is sent to onboarding first; the original fractions loop lives at /practice.
  await page.waitForURL(/\/(onboarding)?$/);
  await page.goto("/practice");
}

test("PS-03 demo: mistake saved, next session aims at it, guess rejected, two verified answers master it", async ({ page }) => {
  await signInStudent(page, "Debu Mondal");
  await expect(page.getByText("Local test mode")).toBeVisible(); // persistent indicator
  await expect(page.getByText("Diagnostic question")).toBeVisible();

  // 1. Adding denominators, with the student's reasoning.
  let q = await readQuestion(page);
  await page.getByLabel("Your answer").fill(`${q.a + q.c}/${q.b + q.d}`);
  await page.getByLabel("How did you solve it?").fill("I added the tops and the bottoms");
  await page.getByRole("button", { name: "Check my answer" }).click();
  await expect(page.getByText("Confirmed mistake")).toBeVisible();
  await expect(page.getByText("M01 · Adding denominators")).toBeVisible();

  // 2. Next session is aimed at that mistake, explained from evidence.
  await page.getByRole("button", { name: "Next question" }).click();
  await expect(page.getByText(/Aimed at: Adding denominators/)).toBeVisible();
  await page.getByRole("button", { name: "Why this question?" }).click();
  await expect(page.getByText(new RegExp(`${q.a}/${q.b} \\+ ${q.c}/${q.d} → ${q.a + q.c}/${q.b + q.d}`))).toBeVisible();

  // 3. Right answer, but guessed: not counted.
  q = await readQuestion(page);
  let r = right(q);
  await page.getByLabel("Your answer").fill(`${r.x + r.y}/${r.L}`);
  await page.getByLabel("How did you solve it?").fill("I guessed");
  await page.getByRole("button", { name: "Check my answer" }).click();
  await expect(page.getByRole("heading", { name: "Correct, but understanding not verified" })).toBeVisible();

  // 4. Verification question: structured working, checked in code.
  await page.getByRole("button", { name: "Next question" }).click();
  await expect(page.getByText(/Verification question/)).toBeVisible();
  q = await readQuestion(page);
  r = right(q);
  await page.getByLabel("Your answer").fill(`${r.x + r.y}/${r.L}`);
  await page.getByLabel("Common denominator").fill(String(r.L));
  await page.getByLabel("First numerator becomes").fill(String(r.x));
  await page.getByLabel("Second numerator becomes").fill(String(r.y));
  await page.getByLabel("Final answer").fill(`${r.x + r.y}/${r.L}`);
  await page.getByRole("button", { name: "Check my answer" }).click();
  await expect(page.getByRole("heading", { name: /Understanding verified/ })).toBeVisible();

  // 5. A second, different question with steps in the reasoning → mastered, memory corrected.
  await page.getByRole("button", { name: "Next question" }).click();
  q = await readQuestion(page);
  r = right(q);
  await page.getByLabel("Your answer").fill(`${r.x + r.y}/${r.L}`);
  await page.getByLabel("How did you solve it?").fill(`${q.a}/${q.b} = ${r.x}/${r.L} and ${q.c}/${q.d} = ${r.y}/${r.L}, so ${r.x}/${r.L} + ${r.y}/${r.L}`);
  await page.getByRole("button", { name: "Check my answer" }).click();
  await expect(page.getByText(/is now mastered/)).toBeVisible();
  await expect(page.getByText("memories.correct").first()).toBeVisible();

  // 6. Memory inspector shows it, with the correction history.
  await page.goto("/memory");
  await expect(page.getByRole("heading", { name: "What ReThink remembers" })).toBeVisible();
  await expect(page.getByText("Mastered").first()).toBeVisible();
  await page.getByRole("button", { name: "View memory history" }).click();
  await expect(page.getByText(/MASTERED on/).first()).toBeVisible();
  await expect(page.getByText(/needs practice/).first()).toBeVisible();
  await page.keyboard.press("Escape");

  // 7. Forget me, verified by a fresh read.
  await page.getByRole("button", { name: "Delete my history" }).click();
  await page.getByLabel("Type DELETE to confirm").fill("DELETE");
  await page.getByRole("dialog").getByRole("button", { name: "Delete my history" }).click();
  await expect(page.getByText(/fresh read confirmed nothing remains/)).toBeVisible();
});

test("teacher: dashboard, Same Answer Different Thinking, memory impact", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("radio", { name: "Demo" }).click();
  await page.getByLabel("Teacher demo password").fill("teacher-demo");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Class 7A · Fractions" })).toBeVisible();
  await page.getByRole("button", { name: /Seed synthetic class/ }).click();
  await expect(page.getByText(/Synthetic history written through the engine/)).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText("Tomorrow's recommended revision")).toBeVisible();
  await page.getByRole("button", { name: /Upload class notes|Check upload/ }).click();
  await expect(page.getByText(/Uploaded|Already uploaded/).first()).toBeVisible();

  await page.getByRole("link", { name: "Same Answer, Different Thinking" }).first().click();
  await page.getByRole("button", { name: "Reset both" }).click();
  await page.getByRole("button", { name: /Submit as Asha/ }).click();
  await page.getByRole("button", { name: /Submit as Bikram/ }).click();
  const table = page.locator("table:visible").last(); // Next keeps earlier routes mounted but hidden
  await expect(table.getByText("verified (reasoning)")).toBeVisible();
  await expect(table.getByText("unverified")).toBeVisible();
  await expect(table.getByText("verification", { exact: true })).toBeVisible(); // Bikram: verify first
  await expect(table.getByText("advance", { exact: true })).toBeVisible(); // Asha: moves on

  await page.getByRole("link", { name: "Memory impact" }).first().click();
  await expect(page.getByText("New learner (empty memory space)")).toBeVisible();
  await expect(page.getByText("diagnostic", { exact: true })).toBeVisible();
  await expect(page.getByText(/Returning learner: Riya Saha/)).toBeVisible();
});

test("Bengali interface and Bengali numerals", async ({ page }) => {
  await signInStudent(page, "Riya Saha");
  await page.getByRole("radio", { name: "বাংলা" }).click();
  await expect(page.getByLabel("তুমি কীভাবে সমাধান করলে?")).toBeVisible();
  const q = await readQuestion(page);
  const bn = (s: string) => s.replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[+d]);
  await page.getByLabel("তোমার উত্তর").fill(bn(`${q.a + q.c}/${q.b + q.d}`));
  await page.getByLabel("তুমি কীভাবে সমাধান করলে?").fill("হর যোগ করেছি");
  await page.getByRole("button", { name: "উত্তর মেলাও" }).click();
  await expect(page.getByText("নিশ্চিত ভুল")).toBeVisible();
});

test("API rejects unauthenticated and malformed requests", async ({ request }) => {
  expect((await request.get("/api/memory")).status()).toBe(401);
  expect((await request.post("/api/attempts", { data: {} })).status()).toBe(401);
  const health = await request.get("/api/health");
  expect(health.status()).toBe(200);
  const h = await health.json();
  expect(h.memory.mode).toBe("local-test");
  expect(JSON.stringify(h)).not.toMatch(/secret|GENIFFY_API_KEY=/i);
});
