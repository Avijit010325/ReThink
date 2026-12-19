// Study material: PDF text layer (no AI), Gemini vision (mocked network), no-key fallback, limits, save → practise → delete.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";

vi.stubEnv("MEMORY_MODE", "local-test");
vi.stubEnv("LOCAL_TEST_LEARN_DELAY_MS", "0");
vi.stubEnv("SESSION_SECRET", "integration-test-secret-123456");
vi.stubEnv("DATABASE_URL", "");
vi.stubEnv("GEMINI_API_KEY", "");

/** A minimal, valid one-page PDF whose text layer holds `lines`. */
function pdfWith(lines: string[]) {
  const esc = (s: string) => s.replace(/[\\()]/g, (c) => `\\${c}`);
  const content = `BT /F1 14 Tf 50 750 Td 18 TL ${lines.map((l) => `(${esc(l)}) '`).join(" ")} ET`;
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objs.forEach((o, i) => { offsets.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new TextEncoder().encode(out);
}
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const person = { id: "s10", name: "Test", initials: "T", role: "student" as const };

let M: typeof import("@/lib/services/material");
beforeAll(async () => { M = await import("@/lib/services/material"); });
afterAll(async () => { vi.unstubAllGlobals(); (await import("@/lib/db/client")).resetDb(); });

describe("reading uploads", () => {
  it("a digital PDF is read from its own text layer, with no AI", async () => {
    const r = await M.extractUpload({ bytes: pdfWith(["Chapter 3: Fractions", "To add fractions, make the denominators equal.", "Q1. 3/4 + 2/5", "Q2. 1/6 + 1/4 in simplest form"]), type: "application/pdf", name: "ch3.pdf" });
    expect(r).toMatchObject({ engine: "pdf-text", pages: 1, note: null });
    expect(r.text).toMatch(/3\/4 \+ 2\/5/);
    const a = M.analyse(r.text);
    expect(a.problems.map((p) => p.label)).toEqual(["3/4 + 2/5", "1/6 + 1/4"]);
    expect(a.chapters[0].concept).toBe("fractions_add");
  });

  it("a photo with no Gemini key returns nothing and says why (so the browser can read it on-device)", async () => {
    const r = await M.extractUpload({ bytes: PNG, type: "image/png", name: "page.png" });
    expect(r.engine).toBe("none");
    expect(r.note).toMatch(/GEMINI_API_KEY/);
  });

  it("a photo with Gemini configured is transcribed, and only the schema-valid reply is used", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    (await import("@/lib/env")).resetEnvCache();
    const calls: { url: string; body: { contents: { parts: unknown[] }[] } }[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, body: JSON.parse(String(init.body)) });
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ text: "A bag contains 3 red and 5 blue balls.\nFind the probability that it is red." }) }] } }] }), { status: 200 });
    }));
    const r = await M.extractUpload({ bytes: PNG, type: "image/png", name: "page.png" });
    expect(r.engine).toBe("gemini");
    expect(M.analyse(r.text).problems).toEqual([expect.objectContaining({ concept: "probability_basic", params: [3, 5] })]);
    expect(calls[0].url).toMatch(/generativelanguage\.googleapis\.com/);
    expect(JSON.stringify(calls[0].body.contents[0].parts[0])).toMatch(/"mimeType":"image\/png"/);

    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "not json" }] } }] }), { status: 200 })));
    expect((await M.extractUpload({ bytes: PNG, type: "image/png", name: "p.png" })).engine).toBe("none");
    vi.unstubAllGlobals();
    vi.stubEnv("GEMINI_API_KEY", "");
    (await import("@/lib/env")).resetEnvCache();
  });

  it("refuses empty, oversized and unsupported files", async () => {
    await expect(M.extractUpload({ bytes: new Uint8Array(), type: "image/png", name: "x" })).rejects.toMatchObject({ status: 400 });
    await expect(M.extractUpload({ bytes: new Uint8Array(M.MAX_UPLOAD_BYTES + 1), type: "image/png", name: "x" })).rejects.toMatchObject({ status: 413 });
    await expect(M.extractUpload({ bytes: new TextEncoder().encode("hello"), type: "text/plain", name: "x.txt" })).rejects.toMatchObject({ status: 415 });
  });
});

describe("questions from the material itself", () => {
  const LINES = ["Photosynthesis is the process by which green plants make their own food.", "The green pigment that absorbs light is called chlorophyll.", "Mitochondria are the organelles where aerobic respiration happens.", "Glucose is stored in plants in the form of starch.", "1. Which pigment absorbs light?", "(a) Melanin (b) Chlorophyll (c) Keratin (d) Haemoglobin", "Answer: b", "2. What is glucose stored as?"];

  it("a science PDF gives questions with no key; answers stay on the server until asked", async () => {
    const r = await M.extractUpload({ bytes: pdfWith(LINES), type: "application/pdf", name: "bio.pdf" });
    const saved = await M.saveMaterial(person, { title: "Biology", text: r.text, engine: "pdf-text" });
    expect(saved.problems).toHaveLength(0);
    expect(saved.questions).toBeGreaterThanOrEqual(4);
    expect((await M.listMaterials(person))[0].questions).toBe(saved.questions);

    const quiz = await M.materialQuiz(person, saved.id);
    expect(JSON.stringify(quiz)).not.toMatch(/"answer"|"passage"/);
    const mcq = quiz.questions[0];
    expect(mcq).toMatchObject({ origin: "printed", options: ["Melanin", "Chlorophyll", "Keratin", "Haemoglobin"], markable: true });
    expect(await M.answerQuiz(person, saved.id, mcq.id, 1)).toMatchObject({ correct: true });
    expect(await M.answerQuiz(person, saved.id, mcq.id, 0)).toMatchObject({ correct: false, answer: 1 });
    await expect(M.answerQuiz(person, saved.id, mcq.id, null)).rejects.toMatchObject({ status: 400 });
    const open = quiz.questions[1];
    expect(open).toMatchObject({ options: [], markable: false });
    expect(await M.answerQuiz(person, saved.id, open.id, null)).toMatchObject({ correct: null, passage: expect.stringContaining("starch") });

    const other = { ...person, id: "s11" };
    await expect(M.materialQuiz(other, saved.id)).rejects.toMatchObject({ status: 404 });
    await expect(M.answerQuiz(other, saved.id, mcq.id, 1)).rejects.toMatchObject({ status: 404 });
    await M.deleteMaterial(person, saved.id);
  });

  it("with Gemini, keeps only questions whose answer is in the text, and reuses them", async () => {
    const saved = await M.saveMaterial(person, { title: "Biology", text: LINES.join("\n"), engine: "typed" });
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    (await import("@/lib/env")).resetEnvCache();
    const questions = [
      { question: "What stores the glucose?", options: ["starch", "protein", "fat", "water"], answerIndex: 0, evidence: "Glucose is stored in plants in the form of starch." },
      { question: "Who discovered the cell?", options: ["Robert Hooke", "Darwin", "Newton", "Curie"], answerIndex: 0, evidence: "Robert Hooke discovered the cell in 1665." },
    ];
    const f = vi.fn(async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ questions }) }] } }] }), { status: 200 }));
    vi.stubGlobal("fetch", f);
    const quiz = await M.materialQuiz(person, saved.id);
    expect(quiz.questions.filter((q) => q.origin === "ai").map((q) => q.prompt)).toEqual(["What stores the glucose?"]);
    expect(quiz.questions.filter((q) => q.origin === "printed")).toHaveLength(2);
    expect(await M.materialQuiz(person, saved.id)).toEqual(quiz);
    expect(f).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
    vi.stubEnv("GEMINI_API_KEY", "");
    (await import("@/lib/env")).resetEnvCache();
    await M.deleteMaterial(person, saved.id);
  });
});

describe("save → practise my own problem → delete", () => {
  it("re-derives problems on the server, checks answers with the exact verifier, and deletes everywhere", async () => {
    const saved = await M.saveMaterial(person, { title: "Fractions homework", text: "Homework\n1) 2/3 + 1/4\n2) 1/2 + 1/5", engine: "typed" });
    expect(saved.problems.map((p) => p.label)).toEqual(["2/3 + 1/4", "1/2 + 1/5"]);
    const list = await M.listMaterials(person);
    expect(list[0]).toMatchObject({ id: saved.id, title: "Fractions homework" });

    const q = await M.materialQuestion(person, saved.id, 0, "en");
    expect(q.question.validatedParameters.slice(0, 4)).toEqual([2, 3, 1, 4]);
    expect(q.plan.why.en).toMatch(/your own material/);

    const S = await import("@/lib/services/studio");
    const r = await S.answerQuestion(person, { token: q.question.token, attemptId: randomUUID(), answer: "3/7", reasoning: "added tops and bottoms", working: {}, lang: "en", deferFeedback: false });
    expect(r).toMatchObject({ diagnosis: expect.objectContaining({ result: "incorrect" }) });
    const L = await import("@/lib/services/learner");
    const attempts = (await L.loadLearner({ kind: "student", id: person.id })).state.attempts;
    expect(attempts.some((a) => a.questionId === `own_${saved.id}_0` && a.result === "incorrect")).toBe(true);

    await expect(M.materialQuestion(person, saved.id, 9, "en")).rejects.toMatchObject({ status: 404 });
    await expect(M.materialQuestion({ ...person, id: "s11" }, saved.id, 0, "en")).rejects.toMatchObject({ status: 404 }); // not yours

    await M.deleteMaterial(person, saved.id);
    expect(await M.listMaterials(person)).toHaveLength(0);
  });
});
