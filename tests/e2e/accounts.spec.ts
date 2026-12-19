import { expect, test } from "@playwright/test";

const uniq = () => Math.random().toString(36).slice(2, 8);

test("real accounts: teacher creates a class, student signs up with the code, teacher sees them", async ({ browser }) => {
  // Teacher signs up and creates a class.
  const tctx = await browser.newContext();
  const t = await tctx.newPage();
  await t.goto("/");
  await t.getByRole("radio", { name: "Create account" }).click();
  await t.getByRole("radio", { name: "Teacher" }).click();
  await t.getByLabel("Name").fill("Priya Teacher");
  await t.getByLabel("Email").fill(`priya.${uniq()}@example.test`);
  await t.getByLabel("Password").fill("short");
  await t.getByRole("button", { name: "Create account" }).click();
  await expect(t.locator("p[role=alert]")).toContainText(/8 characters/); // validated on the server too
  await t.getByLabel("Password").fill("teach1234");
  await t.getByRole("button", { name: "Create account" }).click();
  await expect(t.getByText("Create your first class")).toBeVisible();
  await t.getByRole("link", { name: /Create a class/ }).click();
  await t.getByLabel("Class name").fill("Class 8B · Maths");
  await t.getByRole("button", { name: "Create class" }).click();
  const code = (await t.locator("p[role=status] b").innerText()).trim();
  expect(code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);

  // Student signs up with that code (in a separate browser context: separate cookies).
  const sctx = await browser.newContext();
  const s = await sctx.newPage();
  const email = `rahul.${uniq()}@example.test`;
  await s.goto("/");
  await s.getByRole("radio", { name: "Create account" }).click();
  await s.getByLabel("Name").fill("Rahul Student");
  await s.getByLabel("Email").fill(email);
  await s.getByLabel("Password").fill("learn1234");
  await s.getByLabel("Class code (optional)").fill(code.toLowerCase());
  await s.getByRole("button", { name: "Create account" }).click();
  await s.waitForURL(/\/onboarding$/);

  // Sign out and back in with the password.
  await s.getByRole("button", { name: /Sign out/ }).click();
  await s.getByLabel("Email").fill(email);
  await s.getByLabel("Password").fill("wrong-pass1");
  await s.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(s.locator("p[role=alert]")).toContainText("Email or password is incorrect");
  await s.getByLabel("Password").fill("learn1234");
  await s.getByRole("button", { name: "Sign in", exact: true }).click();
  await s.waitForURL(/\/onboarding$/);

  // The teacher sees the student in their class; the student's data is reachable only by that teacher.
  await t.reload();
  await expect(t.getByText("Rahul Student")).toBeVisible();
  const other = await browser.newContext();
  const o = await other.newPage();
  await o.goto("/");
  await o.getByRole("radio", { name: "Demo" }).click();
  await o.getByLabel(/Teacher demo password/).fill("teacher-demo");
  await o.getByRole("button", { name: "Sign in", exact: true }).click();
  await o.waitForURL(/\/teacher$/);
  const cls = await (await o.request.get("/api/classes")).json();
  const ids = cls.classes.flatMap((c: { members: { name: string }[] }) => c.members.map((m) => m.name));
  expect(ids).not.toContain("Rahul Student");
  await Promise.all([tctx.close(), sctx.close(), other.close()]);
});

test("API refuses requests without a session and rate-limits sign-in attempts", async ({ request }) => {
  expect((await request.get("/api/classes")).status()).toBe(401);
  const statuses = [];
  for (let i = 0; i < 12; i++) statuses.push((await request.post("/api/session", { data: { kind: "login", email: "nobody@example.test", password: "x" } })).status());
  expect(statuses).toContain(401);
  expect(statuses).toContain(429);
  const ready = await request.get("/api/health/ready");
  expect((await ready.json()).ok).toBe(true);
});
