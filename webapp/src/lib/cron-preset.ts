// Schedule presets the routine editor offers, and their round trip to cron. Anything that
// does not fit a preset is kept as a raw cron ("custom") — never rewritten behind the owner.

export type Preset =
  | { kind: "minutes"; every: number }
  | { kind: "hourly"; minute: number }
  | { kind: "daily"; hour: number; minute: number }
  | { kind: "weekly"; days: number[]; hour: number; minute: number }
  | { kind: "monthly"; days: number[]; hour: number; minute: number }
  | { kind: "custom"; cron: string };

const int = (s: string) => (/^\d+$/.test(s) ? Number(s) : null);
const list = (s: string) => {
  const parts = s.split(",").map(int);
  return parts.every((p) => p !== null) ? (parts as number[]) : null;
};

export function parseCron(cron: string): Preset {
  const f = cron.trim().split(/\s+/);
  if (f.length !== 5 || f[3] !== "*") return { kind: "custom", cron };
  const [min, hour, dom, , dow] = f;
  const every = /^\*\/(\d+)$/.exec(min);
  if (every && hour === "*" && dom === "*" && dow === "*") return { kind: "minutes", every: Number(every[1]) };
  const m = int(min);
  if (m === null) return { kind: "custom", cron };
  if (hour === "*" && dom === "*" && dow === "*") return { kind: "hourly", minute: m };
  const h = int(hour);
  if (h === null) return { kind: "custom", cron };
  if (dom === "*" && dow === "*") return { kind: "daily", hour: h, minute: m };
  const dows = dom === "*" ? list(dow) : null;
  if (dows) return { kind: "weekly", days: dows.map((d) => d % 7), hour: h, minute: m };
  const doms = dow === "*" ? list(dom) : null;
  if (doms) return { kind: "monthly", days: doms, hour: h, minute: m };
  return { kind: "custom", cron };
}

export function toCron(p: Preset): string {
  switch (p.kind) {
    case "minutes":
      return `*/${p.every} * * * *`;
    case "hourly":
      return `${p.minute} * * * *`;
    case "daily":
      return `${p.minute} ${p.hour} * * *`;
    case "weekly":
      return `${p.minute} ${p.hour} * * ${[...p.days].sort((a, b) => a - b).join(",")}`;
    case "monthly":
      return `${p.minute} ${p.hour} ${[...p.days].sort((a, b) => a - b).join(",")} * *`;
    case "custom":
      return p.cron.trim();
  }
}
