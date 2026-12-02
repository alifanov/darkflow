// Next run of a 5-field cron expression, in the server's local time (the worker runs on the
// same machine, so that is the schedule's time too).
// ponytail: minute-by-minute scan, ≤ 35 days ahead (~50k steps) — fine for a page render of
// 21 routines; swap in a real cron lib if expressions with years or L/W/# ever appear.

function matches(field: string, value: number, min: number): boolean {
  return field.split(",").some((part) => {
    const [range, stepStr] = part.split("/");
    const step = stepStr ? Number(stepStr) : 1;
    let lo: number, hi: number;
    if (range === "*") [lo, hi] = [min, Infinity];
    else if (range.includes("-")) [lo, hi] = range.split("-").map(Number) as [number, number];
    else [lo, hi] = [Number(range), stepStr ? Infinity : Number(range)];
    return value >= lo && value <= hi && (value - lo) % step === 0;
  });
}

export function nextRun(cron: string, from = new Date()): Date | null {
  const f = cron.trim().split(/\s+/);
  if (f.length !== 5) return null;
  const [min, hour, dom, mon, dow] = f;
  const d = new Date(from);
  d.setSeconds(0, 0);
  for (let i = 0; i < 35 * 24 * 60; i++) {
    d.setMinutes(d.getMinutes() + 1);
    const wd = d.getDay();
    if (
      matches(min, d.getMinutes(), 0) &&
      matches(hour, d.getHours(), 0) &&
      matches(dom, d.getDate(), 1) &&
      matches(mon, d.getMonth() + 1, 1) &&
      (matches(dow, wd, 0) || (wd === 0 && matches(dow, 7, 0)))
    ) {
      return d;
    }
  }
  return null;
}

// "через 7 мин" / "через 12 ч 37 мин" / "через 4 дн 22 ч"
export function untilRu(when: Date, from = new Date()): string {
  const m = Math.max(1, Math.round((when.getTime() - from.getTime()) / 60_000));
  if (m < 60) return `через ${m} мин`;
  const h = Math.floor(m / 60);
  if (h < 24) return `через ${h} ч${m % 60 ? ` ${m % 60} мин` : ""}`;
  const days = Math.floor(h / 24);
  return `через ${days} дн${h % 24 ? ` ${h % 24} ч` : ""}`;
}
