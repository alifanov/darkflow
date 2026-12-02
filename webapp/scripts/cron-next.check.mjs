// Self-check for src/lib/cron-next.ts. Run: node webapp/scripts/cron-next.check.mjs (Node ≥ 23 strips TS types).
import assert from "node:assert";
import { nextRun, untilRu } from "../src/lib/cron-next.ts";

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
console.log("cron-next: ok");
