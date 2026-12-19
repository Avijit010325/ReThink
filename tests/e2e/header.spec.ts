// The header must never let the logo, menu and account controls overlap or run off the screen.
import { expect, test } from "@playwright/test";

test("header parts never overlap, at any width, in English and Bengali", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("radio", { name: "Demo" }).click();
  await page.getByRole("button", { name: /Vinit/ }).click();
  await page.getByRole("button", { name: /Sign out|সাইন আউট/ }).waitFor();
  for (const language of ["English", "বাংলা"]) {
    await page.getByRole("radio", { name: language }).click();
    for (const width of [375, 768, 1024, 1280, 1366, 1440, 1920]) {
      await page.setViewportSize({ width, height: 800 });
      const layout = await page.locator("header").evaluate((header) => {
        const row = header.firstElementChild!;
        const boxes = [...row.children].map((part) => (part.matches("nav") ? part.firstElementChild! : part).getBoundingClientRect()).filter((box) => box.width > 0);
        const logoText = row.querySelector("a span span")?.getBoundingClientRect();
        return {
          smallestGap: Math.min(...boxes.slice(1).map((box, i) => box.left - boxes[i].right)),
          right: boxes.at(-1)!.right,
          logoLineHeight: logoText?.height ?? 0,
        };
      });
      const where = `${language} at ${width}px`;
      expect(layout.smallestGap, `gap between parts, ${where}`).toBeGreaterThanOrEqual(8);
      expect(layout.right, `right edge, ${where}`).toBeLessThanOrEqual(width);
      expect(layout.logoLineHeight, `logo text on one line, ${where}`).toBeLessThan(24);
    }
  }
});
