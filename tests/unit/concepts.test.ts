import { describe, expect, it } from "vitest";
import { CONCEPTS, presentValidated } from "@/lib/engine/concepts/registry";
import { _test as sqlT } from "@/lib/engine/concepts/sql";
import { _test as stackT } from "@/lib/engine/concepts/stack";
import { seededRandom } from "@/lib/engine/questions";
import { CONCEPT_IDS, MISCONCEPTION_CONCEPT } from "@/lib/engine/types";

const Q = (concept: keyof typeof CONCEPTS, params: number[], target: null | string = null) =>
  ({ id: "t", concept, params, difficulty: 1 as const, target: target as never });

describe("every concept: generated questions are solvable and themes never change the answer", () => {
  for (const id of CONCEPT_IDS) {
    it(`${id}: 60 generated questions, all themes`, () => {
      const def = CONCEPTS[id];
      const rand = seededRandom(11);
      for (let i = 0; i < 60; i++) {
        const q = def.generate({ target: null, avoid: [], rand });
        const { answer } = def.solve(q);
        expect(def.diagnose(q, answer, "", undefined).result).toBe("correct");
        for (const theme of def.themes) {
          const p = presentValidated(q, theme, "en");
          expect(def.solve(q).answer).toBe(answer); // presentation can't touch the solution
          if (!p.fallback) expect(p.theme).toBe(theme);
          expect(p.prompt.length).toBeGreaterThan(10);
        }
      }
    });
  }
  it("misconception ids map to their concept", () => {
    for (const [m, c] of Object.entries(MISCONCEPTION_CONCEPT)) expect(CONCEPTS[c].misconceptions).toContain(m);
  });
});

describe("fractions: interest-based presentation (spec examples)", () => {
  const q = Q("fractions_add", [1, 2, 1, 3, 0]);
  it("anime, cricket and gaming versions all keep 1/2 and 1/3 and the answer 5/6", () => {
    for (const t of ["anime", "cricket", "gaming"] as const) {
      const p = presentValidated(q, t, "en");
      expect(p.fallback).toBe(false);
      expect(p.prompt).toContain("1/2");
      expect(p.prompt).toContain("1/3");
    }
    expect(CONCEPTS.fractions_add.solve(q).answer).toBe("5/6");
  });
  it("rejects a 'parts of one whole' story when the sum is more than 1, and falls back", () => {
    const big = Q("fractions_add", [3, 4, 2, 3, 0]); // 17/12
    const p = presentValidated(big, "cricket", "en");
    expect(p.fallback).toBe(true);
    expect(p.theme).toBe("exam");
    expect(presentValidated(big, "football", "en").fallback).toBe(false); // kilometres can exceed 1
  });
  it("falls back for a theme with no curated template", () => {
    expect(presentValidated(Q("sql_join", [sqlSeed(), 1]), "music", "en")).toMatchObject({ fallback: true, theme: "exam" });
  });
});

function sqlSeed() {
  for (let s = 1; s < 10000; s++) if (sqlT.joinData(s)) return s;
  throw new Error("no seed");
}

describe("probability", () => {
  const q = Q("probability_basic", [5, 3]);
  it("5 red and 3 blue → 5/8; decimal and percent accepted; anime keeps the counts", () => {
    expect(CONCEPTS.probability_basic.solve(q).answer).toBe("5/8");
    expect(CONCEPTS.probability_basic.diagnose(q, "0.625", "", undefined).result).toBe("correct");
    expect(CONCEPTS.probability_basic.diagnose(q, "62.5%", "", undefined).result).toBe("correct");
    expect(presentValidated(q, "anime", "en").prompt).toMatch(/5 fire-energy crystals and 3 water-energy crystals/);
  });
  it("odds (5/3) is confirmed only with evidence", () => {
    expect(CONCEPTS.probability_basic.diagnose(q, "5/3", "", undefined)).toMatchObject({ candidates: ["P01"], confirmed: null, clarificationRequired: true });
    expect(CONCEPTS.probability_basic.diagnose(q, "5/3", "5 to 3", undefined).confirmed).toBe("P01");
    expect(CONCEPTS.probability_basic.diagnose(q, "1/2", "it's either red or blue", undefined).confirmed).toBe("P02");
  });
  it("understanding needs the counting, not just the number", () => {
    const d = CONCEPTS.probability_basic.diagnose(q, "5/8", "I guessed", undefined);
    expect(CONCEPTS.probability_basic.understand(q, d, "I guessed", undefined).status).toBe("unverified");
    expect(CONCEPTS.probability_basic.understand(q, d, "5 out of 8 in total", undefined).status).toBe("verified");
  });
});

describe("SQL joins", () => {
  const seed = sqlSeed();
  it("LEFT JOIN treated as INNER JOIN is detected and confirmed by reasoning", () => {
    const q = Q("sql_join", [seed, 1]);
    const x = sqlT.joinNumbers(q.params);
    const d = CONCEPTS.sql_join.diagnose(q, String(x.inner), "I dropped the ones with no match", undefined);
    expect(d.confirmed).toBe("J01");
    expect(CONCEPTS.sql_join.solve(q).answer).toBe(String(x.left));
  });
  it("themes rename tables but keep the same rows", () => {
    const q = Q("sql_join", [seed, 0]);
    const a = presentValidated(q, "cricket", "en"), b = presentValidated(q, "real_world", "en");
    if (a.exhibit.kind !== "tables" || b.exhibit.kind !== "tables") throw new Error("expected tables");
    expect(a.exhibit.tables.map((t) => t.rows.length)).toEqual(b.exhibit.tables.map((t) => t.rows.length));
    expect(a.exhibit.tables[0].name).toBe("players");
    expect(b.exhibit.tables[0].name).toBe("employees");
  });
});

describe("SQL GROUP BY", () => {
  it("COUNT instead of SUM is detected", () => {
    let seed = 1;
    while (!sqlT.groupData(seed)) seed++;
    const q = Q("sql_groupby", [seed]);
    const x = sqlT.groupNumbers(q.params);
    expect(CONCEPTS.sql_groupby.diagnose(q, String(x.count), "I counted the rows", undefined).confirmed).toBe("G01");
    expect(CONCEPTS.sql_groupby.diagnose(q, String(x.sum), "", undefined).result).toBe("correct");
  });
});

describe("stacks", () => {
  it("queue order is detected as FIFO; the correct order verifies with the top item", () => {
    let seed = 1;
    while (!stackT.valid(seed)) seed++;
    const q = Q("stack_lifo", [seed]);
    const s = stackT.simulate(stackT.ops(seed)!);
    const L = "ABCDEF";
    expect(CONCEPTS.stack_lifo.diagnose(q, s.queue.map((i) => L[i]).join(","), "first in first out", undefined).confirmed).toBe("S01");
    const right = s.stack.map((i) => L[i]).join(" ");
    const d = CONCEPTS.stack_lifo.diagnose(q, right, "", undefined);
    expect(d.result).toBe("correct");
    expect(CONCEPTS.stack_lifo.understand(q, d, "", { topAtFirstPop: L[s.topAtFirstPop] }).status).toBe("verified");
  });
});
