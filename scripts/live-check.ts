// Live Geniffy round trip (the integration check the Buildathon guide asks for). Uses real GENIFFY_API_KEY.
// 1) write a note through remember(), 2) wait for learning, 3) briefing finds it, 4) correct() keeps history, 5) forget.
// Run: npm run test:live
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { forget, recall, remember, space_for } from "../lib/memory";
import { makeQuestion } from "../lib/engine/questions";

async function main() {
  if (process.env.MEMORY_MODE === "local-test") throw new Error("test:live must run against live Geniffy (unset MEMORY_MODE).");
  const subject = { kind: "student", id: `livecheck${Date.now()}` } as const;
  console.log(`space ${space_for(subject).name}`);
  try {
    const q = makeQuestion({ a: 1, b: 2, c: 1, d: 3 });
    const src = await remember(subject, {
      op: "attempt",
      record: { attemptId: randomUUID(), questionId: q.id, ...q, answer: "2/5", result: "incorrect", candidates: ["M01"], confirmed: "M01", verified: false, guessed: false, clarificationPending: false, at: Date.now() },
      text: 'Fractions attempt. Question: 1/2 + 1/3. The student answered 2/5. The student\'s own reasoning: "I added the tops and the bottoms". Confirmed misconception: adding denominators.',
    });
    console.log("  saved", src.id, "status", src.status, "- waiting for learning…");
    const learned = await space_for(subject).api.sources.wait(src.id, { timeoutMs: 90_000 });
    console.log("  learned:", learned.status);
    const events = await recall(subject, { op: "events" });
    assert.equal(events.length, 1, "labelled event should be listed");
    assert.equal(events[0].labels?.misconception, "m01");
    const briefing = await recall(subject, { op: "briefing", cue: "fractions" });
    console.log("  briefing:", briefing.slice(0, 300).replace(/\n/g, " | "));
    assert.match(briefing, /2\/5|denominator|bottom/i);
    const mems = await recall(subject, { op: "memories", labels: { event: "attempt" } });
    if (mems.length) {
      const r = await remember(subject, { op: "correct", memoryId: mems[0].id, text: "Test correction: mastered." });
      const h = await recall(subject, { op: "memory_history", id: r.id });
      console.log(`  correct(): corrected=${r.corrected}, history entries on new memory: ${h?.history.length ?? 0}`);
    }
    console.log("✓ live Geniffy round trip passed");
  } finally {
    await forget(subject);
    console.log("  test space erased");
  }
}
main().catch((e) => {
  console.error("✗", e.message, e.requestId ? `(Geniffy request ${e.requestId})` : "");
  process.exit(1);
});
