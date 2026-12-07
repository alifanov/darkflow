// node src/lib/streak.test.ts — Node strips the types itself.
import assert from "node:assert/strict";
import { decide, streakOf } from "./streak.ts";

const seen = new Set(["r3", "r2"]);
assert.equal(streakOf(["r3", "r2", "r1"], seen, "r4"), 3); // r4 + r3 + r2, r1 clean
assert.equal(streakOf(["r4", "r3", "r2", "r1"], seen, "r4"), 3); // own log already in
assert.equal(streakOf(["r3", "r9", "r2"], seen, "r4"), 2); // r9 was clean → streak broken
assert.equal(streakOf([], seen, null), 1);

const base = { kind: "signal" as const, status: "open", task: null, hypothesis: false, streak: 1, sources: 1 };
assert.equal(decide(base), "wait");
assert.equal(decide({ ...base, streak: 3 }), "candidate");
assert.equal(decide({ ...base, sources: 2 }), "candidate");
assert.equal(decide({ ...base, hypothesis: true, streak: 5 }), "promoted");
assert.equal(decide({ ...base, status: "dismissed", streak: 5 }), "dismissed");
assert.equal(decide({ ...base, kind: "incident" }), "file-task");
assert.equal(decide({ ...base, kind: "defect", task: { status: "approved" } }), "linked");
assert.equal(decide({ ...base, kind: "defect", task: { status: "closed" } }), "file-task"); // regression
assert.equal(decide({ ...base, streak: 2, runs: 2 }), "candidate"); // obsRuns tuned down
assert.equal(decide({ ...base, streak: 3, runs: 4 }), "wait");
console.log("streak.test: ok");
