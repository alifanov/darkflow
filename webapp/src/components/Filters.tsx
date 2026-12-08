import Link from "next/link";

type Params = Record<string, string | undefined>;
type Option = { value: string; label: string };

// Same URL with one query param changed (undefined = drop it). Filters are plain links:
// no client state, the URL is the filter, so it can be bookmarked and shared.
export function hrefWith(path: string, params: Params, key: string, value?: string) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...params, [key]: value })) if (v) q.set(k, v);
  const s = q.toString();
  return s ? `${path}?${s}` : path;
}

// One row of filter chips: «все» + an option per value.
export function FilterRow({ path, params, name, label, options }: { path: string; params: Params; name: string; label: string; options: Option[] }) {
  const current = params[name];
  const chip = (text: string, value: string | undefined) => {
    const on = current === value;
    return (
      <Link
        key={value ?? "all"}
        href={hrefWith(path, params, name, value)}
        aria-current={on ? "true" : undefined}
        className="whitespace-nowrap rounded-full px-3 py-1 text-sm"
        style={{ background: on ? "var(--accent)" : "var(--surface)", color: on ? "var(--bg)" : "var(--muted)", fontWeight: on ? 600 : 400 }}
      >
        {text}
      </Link>
    );
  };
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="w-24 shrink-0 text-[13px]" style={{ color: "var(--muted)" }}>
        {label}
      </span>
      {chip("все", undefined)}
      {options.map((o) => chip(o.label, o.value))}
    </div>
  );
}

export const when = (d: Date | null) => (d ? d.toLocaleDateString("ru-RU", { day: "numeric", month: "short" }) : "—");

export function Pill({ children, tone = "grey" }: { children: React.ReactNode; tone?: "grey" | "amber" | "red" | "green" | "cyan" }) {
  const c = {
    grey: { bg: "var(--surface-2)", fg: "var(--muted)" },
    amber: { bg: "#544523", fg: "#f2cf8a" },
    red: { bg: "#572c27", fg: "#f6a49b" },
    green: { bg: "#264034", fg: "#9be3b9" },
    cyan: { bg: "#1f3a3e", fg: "#9be6ef" },
  }[tone];
  return (
    <span className="whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold" style={{ background: c.bg, color: c.fg }}>
      {children}
    </span>
  );
}
