import { expect, test } from "@playwright/test";

/** A one-page digital PDF whose text layer holds `lines` (same builder as the integration test). */
function pdfWith(lines: string[]) {
  const esc = (s: string) => s.replace(/[\\()]/g, (c) => `\\${c}`);
  const content = `BT /F1 14 Tf 50 750 Td 18 TL ${lines.map((l) => `(${esc(l)}) '`).join(" ")} ET`;
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objs.forEach((o, i) => { offsets.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(out);
}

test("upload a PDF → check the text → save → practise my own problem → delete", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("radio", { name: "Demo" }).click();
  await page.getByRole("button", { name: /Sneha Dutta/ }).click();
  await page.waitForTimeout(1500);
  await page.goto("/material");
  await expect(page.getByRole("heading", { name: "Practise from your own notes" })).toBeVisible();

  await page.getByLabel("Choose a photo or PDF").setInputFiles({
    name: "Fractions worksheet.pdf", mimeType: "application/pdf",
    buffer: pdfWith(["Chapter 4: Fractions", "Make the denominators equal before adding.", "Q1. 2/3 + 1/4", "Q2. 1/2 + 1/5"]),
  });
  await expect(page.getByText("Read from the PDF's own text (no AI)")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByLabel("Title")).toHaveValue("Fractions worksheet");
  await expect(page.getByText("2/3 + 1/4", { exact: true })).toBeVisible();
  await expect(page.getByText("Adding fractions").first()).toBeVisible();

  // The student corrects the text; analysis follows the edit.
  const box = page.getByLabel(/Text \(fix anything/);
  await box.fill(`${await box.inputValue()}\nQ3. 3/5 + 1/10`);
  await expect(page.getByText("3/5 + 1/10", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Looks right, save it" }).click();

  const card = page.locator("li", { hasText: "Fractions worksheet" });
  await expect(card).toBeVisible();
  await card.getByRole("button", { name: /Practise my 3 problems/ }).click();
  await expect(page.getByText("From your material")).toBeVisible();
  await page.getByLabel("Your answer").fill("3/7");
  await page.getByLabel("How did you solve it?").fill("I added the tops and the bottoms");
  await page.getByRole("button", { name: "Check my answer" }).click();
  await expect(page.getByText(/Adding denominators|Not quite|Incorrect/i).first()).toBeVisible();

  await page.getByRole("button", { name: "Back to my material" }).click();
  await page.locator("li", { hasText: "Fractions worksheet" }).getByRole("button", { name: /Delete/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Nothing saved yet.")).toBeVisible();
});

test("an unreadable photo with no AI key offers on-device reading or typing", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("radio", { name: "Demo" }).click();
  await page.getByRole("button", { name: /Sneha Dutta/ }).click();
  await page.waitForTimeout(1500);
  await page.goto("/material");
  await page.getByLabel("Choose a photo or PDF").setInputFiles({ name: "page.png", mimeType: "image/png", buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]) });
  await expect(page.getByText(/AI reading isn't set up/)).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Read on this device" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Looks right, save it" })).toBeDisabled();
});

test("a biology PDF asks questions from its own content", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("radio", { name: "Demo" }).click();
  await page.getByRole("button", { name: /Sneha Dutta/ }).click();
  await page.waitForTimeout(1500);
  await page.goto("/material");
  await page.getByLabel("Choose a photo or PDF").setInputFiles({
    name: "Life processes.pdf", mimeType: "application/pdf",
    buffer: pdfWith(["Photosynthesis is the process by which green plants make their own food.", "The green pigment that absorbs light is called chlorophyll.", "Mitochondria are the organelles where aerobic respiration happens.", "Glucose is stored in plants in the form of starch.", "1. Which pigment absorbs light?", "(a) Melanin (b) Chlorophyll (c) Keratin (d) Haemoglobin", "Answer: b", "2. What is glucose stored as?"]),
  });
  await expect(page.getByText(/questions ready from this material/)).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Looks right, save it" }).click();

  // Saving goes straight to the questions.
  await expect(page.getByRole("heading", { name: "Which pigment absorbs light?" })).toBeVisible();
  await page.getByRole("radio", { name: "Chlorophyll" }).check();
  await page.getByRole("button", { name: "Check my answer" }).click();
  await expect(page.getByText("Correct", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Next question" }).click();

  await expect(page.getByRole("heading", { name: "What is glucose stored as?" })).toBeVisible();
  await page.getByLabel("Your answer").fill("starch");
  await page.getByRole("button", { name: "Compare with my material" }).click();
  await expect(page.getByText("Glucose is stored in plants in the form of starch.")).toBeVisible();
  await page.getByRole("button", { name: "I got it right" }).click();

  await expect(page.getByRole("heading", { name: /_____/ })).toBeVisible();
  while (await page.getByRole("button", { name: "Skip" }).isVisible()) await page.getByRole("button", { name: "Skip" }).click();
  await expect(page.getByRole("heading", { name: "You got 2 of 2 right" })).toBeVisible();
  await page.getByRole("button", { name: "Back to my material" }).click();
  await page.locator("li", { hasText: "Life processes" }).getByRole("button", { name: /Delete/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Nothing saved yet.")).toBeVisible();
});
