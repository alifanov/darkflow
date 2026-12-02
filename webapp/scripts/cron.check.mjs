// Self-check for src/lib/cron-next.ts and cron-preset.ts. Run: node webapp/scripts/cron.check.mjs (Node ≥ 23 strips TS types).
import assert from "node:assert";
import { nextRun, untilRu } from "../src/lib/cron-next.ts";
import { parseCron, toCron } from "../src/lib/cron-preset.ts";

const from = new Date(2026, 11, 1, 19, 53); // Tue 1 Dec, 19:53
const fmt = (d) => d && `${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")} wd${d.getDay()}`;

assert.equal(fmt(nextRun("*/15 * * * *", from)), "1 20:00 wd2");
assert.equal(fmt(nextRun("30 8 * * *", from)), "2 8:30 wd3");
assert.equal(fmt(nextRun("0 18 * * 0", from)), "6 18:00 wd0");
assert.equal(fmt(nextRun("0 18 * * 7", from)), "6 18:00 wd0"); // Sunday as 7
assert.equal(fmt(nextRun("0 4 1,15 * *", from)), "15 4:00 wd2");
assert.equal(fmt(nextRun("0 9 * * 1-5", from)), "2 9:00 wd3");
assert.equal(nextRun("bad", from), null);
assert.equal(untilRu(new Date(2026, 11, 1, 20, 0), from), "через 7 мин");
assert.equal(untilRu(new Date(2026, 11, 2, 8, 30), from), "через 12 ч 37 мин");
assert.equal(untilRu(new Date(2026, 11, 6, 18, 0), from), "через 4 дн 22 ч");
// Presets round-trip; anything else stays raw.
for (const c of ["*/15 * * * *", "0 * * * *", "30 8 * * *", "0 18 * * 0", "0 4 1,15 * *", "0 10 * * 1,6"]) {
  assert.equal(toCron(parseCron(c)), c, c);
}
assert.equal(parseCron("0 18 * * 0").kind, "weekly");
assert.equal(toCron(parseCron("0 18 * * 7")), "0 18 * * 0"); // Sunday 7 normalises to 0
assert.equal(parseCron("0 9 * * 1-5").kind, "custom");
assert.equal(parseCron("0 0 1 1 *").kind, "custom");
console.log("cron: ok");
