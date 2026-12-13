"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { parseCron, toCron, type Preset } from "@/lib/cron-preset";

const MODELS: Record<string, string[]> = { claude: ["haiku", "sonnet", "opus"], codex: ["gpt-6.2-sol", "gpt-5.5"] };
const KINDS: { kind: Preset["kind"]; label: string }[] = [
  { kind: "minutes", label: "Каждые N минут" },
  { kind: "hourly", label: "Каждый час" },
  { kind: "daily", label: "Каждый день" },
  { kind: "weekly", label: "По дням недели" },
  { kind: "monthly", label: "По числам месяца" },
  { kind: "custom", label: "Свой cron" },
];
const DOW = [
  [1, "пн"], [2, "вт"], [3, "ср"], [4, "чт"], [5, "пт"], [6, "сб"], [0, "вс"],
] as const;

type Props = {
  projectId: string;
  name: string;
  initial: { cron: string; engine: string; model: string; enabled: boolean };
  // Modules the project keeps active after this save — a module stays on while any of its
  // routines is enabled (same rule the old routines form used).
  modulesIfEnabled: string[];
  modulesIfDisabled: string[];
};

function presetFromKind(kind: Preset["kind"], cur: Preset, cron: string): Preset {
  const t = "hour" in cur ? { hour: cur.hour, minute: cur.minute } : { hour: 9, minute: 0 };
  switch (kind) {
    case "minutes": return { kind, every: 15 };
    case "hourly": return { kind, minute: 0 };
    case "daily": return { kind, ...t };
    case "weekly": return { kind, days: [1], ...t };
    case "monthly": return { kind, days: [1], ...t };
    case "custom": return { kind, cron };
  }
}

export function RoutineEditor({ projectId, name, initial, modulesIfEnabled, modulesIfDisabled }: Props) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(initial.enabled);
  const [preset, setPreset] = useState<Preset>(parseCron(initial.cron));
  const [engine, setEngine] = useState(initial.engine);
  const [model, setModel] = useState(initial.model);
  const [state, setState] = useState<"idle" | "busy" | "saved" | "queued" | "error">("idle");
  const [clicked, setClicked] = useState(""); // the clicked button, for its spinner
  const cron = toCron(preset);
  const models = MODELS[engine]?.includes(model) ? MODELS[engine] : [...(MODELS[engine] ?? []), model];

  const send = async (routine: Record<string, unknown>, after: "saved" | "queued") => {
    setState("busy");
    setClicked(after);
    const res = await fetch(`/api/projects/${projectId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ modules: enabled ? modulesIfEnabled : modulesIfDisabled, routines: [{ name, ...routine }] }),
    });
    setState(res.ok ? after : "error");
    if (res.ok) router.refresh();
  };

  const seg = (on: boolean) =>
    `rounded-lg px-3.5 py-2 text-sm cursor-pointer ${on ? "font-medium" : ""}`;
  const segStyle = (on: boolean) => ({ background: on ? "var(--surface-2)" : "transparent", color: on ? "var(--text)" : "var(--muted)" });
  const field = "rounded-lg px-2.5 py-1.5 font-mono text-[15px]";
  const fieldStyle = { background: "var(--bg)", border: "1px solid var(--border)", color: "var(--text)" };
  const time = "hour" in preset && (
    <span className="flex items-center gap-2">
      <span style={{ color: "var(--muted)" }}>в</span>
      <input
        aria-label="Час"
        type="number" min={0} max={23}
        value={preset.hour}
        onChange={(e) => setPreset({ ...preset, hour: Number(e.target.value) })}
        className={`${field} w-16`} style={fieldStyle}
      />
      :
      <input
        aria-label="Минута"
        type="number" min={0} max={59}
        value={preset.minute}
        onChange={(e) => setPreset({ ...preset, minute: Number(e.target.value) })}
        className={`${field} w-16`} style={fieldStyle}
      />
    </span>
  );
  const toggleDay = (d: number) =>
    "days" in preset &&
    setPreset({ ...preset, days: preset.days.includes(d) ? preset.days.filter((x) => x !== d) : [...preset.days, d] });

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex cursor-pointer items-center gap-2 rounded-full px-3.5 py-1.5 text-sm" style={{ background: enabled ? "#264034" : "var(--surface)", color: enabled ? "#9be3b9" : "var(--muted)" }}>
          <input type="checkbox" role="switch" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="h-4 w-4 accent-[#6fd39a]" />
          {enabled ? "Включена" : "Выключена"}
        </label>
        <div className="ml-auto flex gap-2">
          <button
            type="button"
            disabled={!enabled || state === "busy"}
            aria-busy={state === "busy" && clicked === "queued"}
            onClick={() => send({ runNow: true, enabled }, "queued")}
            className="flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm disabled:opacity-40"
            style={{ border: "1px solid var(--border)", color: "var(--text)" }}
            title={enabled ? "Воркер запустит рутину на ближайшем тике" : "Сначала включи рутину"}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4l13 8-13 8z" /></svg>
            Запустить сейчас
          </button>
          <button
            type="button"
            disabled={state === "busy" || !cron}
            aria-busy={state === "busy" && clicked === "saved"}
            onClick={() => send({ cron, engine, model, enabled }, "saved")}
            className="flex cursor-pointer items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-40"
            style={{ background: "var(--accent)", color: "#0f2326" }}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" aria-hidden="true"><path d="M5 12l5 5 9-10" /></svg>
            Сохранить
          </button>
        </div>
      </div>
      {state === "saved" && <p className="text-sm" style={{ color: "var(--green)" }}>Сохранено — воркер подхватит на следующем тике.</p>}
      {state === "queued" && <p className="text-sm" style={{ color: "var(--green)" }}>Запрос отправлен — рутина запустится на ближайшем тике воркера.</p>}
      {state === "error" && <p className="text-sm" style={{ color: "var(--red)" }}>Не получилось сохранить — проверь, что webapp и база доступны.</p>}

      <section className="flex flex-col gap-4 rounded-2xl p-5" style={{ background: "var(--surface)" }}>
        <h2 className="flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[.1em]" style={{ color: "var(--muted)" }}>
          <span className="inline-block h-2 w-2 rounded-sm" style={{ background: "var(--accent)" }} />
          Когда запускать
        </h2>
        <div role="radiogroup" aria-label="Расписание" className="flex flex-wrap gap-1 self-start rounded-xl p-1" style={{ background: "var(--bg)" }}>
          {KINDS.map((k) => (
            <button
              key={k.kind}
              type="button"
              role="radio"
              aria-checked={preset.kind === k.kind}
              onClick={() => setPreset(presetFromKind(k.kind, preset, cron))}
              className={seg(preset.kind === k.kind)}
              style={segStyle(preset.kind === k.kind)}
            >
              {k.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {preset.kind === "minutes" && (
            <>
              <span style={{ color: "var(--muted)" }}>каждые</span>
              <input aria-label="Минут" type="number" min={1} max={59} value={preset.every} onChange={(e) => setPreset({ ...preset, every: Number(e.target.value) })} className={`${field} w-20`} style={fieldStyle} />
              <span style={{ color: "var(--muted)" }}>минут</span>
            </>
          )}
          {preset.kind === "hourly" && (
            <>
              <span style={{ color: "var(--muted)" }}>в минуту</span>
              <input aria-label="Минута" type="number" min={0} max={59} value={preset.minute} onChange={(e) => setPreset({ ...preset, minute: Number(e.target.value) })} className={`${field} w-20`} style={fieldStyle} />
            </>
          )}
          {preset.kind === "weekly" && (
            <div className="flex gap-1">
              {DOW.map(([d, label]) => (
                <button key={d} type="button" aria-pressed={preset.days.includes(d)} onClick={() => toggleDay(d)} className="w-10 rounded-lg py-1.5 text-sm cursor-pointer" style={segStyle(preset.days.includes(d))}>
                  {label}
                </button>
              ))}
            </div>
          )}
          {preset.kind === "monthly" && (
            <>
              <span style={{ color: "var(--muted)" }}>числа</span>
              <input
                aria-label="Числа месяца"
                value={preset.days.join(",")}
                onChange={(e) => setPreset({ ...preset, days: e.target.value.split(",").map(Number).filter((n) => n >= 1 && n <= 31) })}
                className={`${field} w-28`} style={fieldStyle}
              />
            </>
          )}
          {time}
          {preset.kind === "custom" && (
            <input aria-label="Cron" value={preset.cron} onChange={(e) => setPreset({ kind: "custom", cron: e.target.value })} className={`${field} w-48`} style={fieldStyle} />
          )}
          <span className="font-mono text-xs" style={{ color: "var(--muted)" }}>cron: {cron || "—"}</span>
        </div>
      </section>

      <section className="flex flex-wrap gap-8 rounded-2xl p-5" style={{ background: "var(--surface)" }}>
        <div className="flex flex-col gap-2">
          <span className="text-[13px] font-semibold uppercase tracking-[.1em]" style={{ color: "var(--muted)" }}>Движок</span>
          <div className="flex gap-1 rounded-xl p-1" style={{ background: "var(--bg)" }}>
            {Object.keys(MODELS).map((e) => (
              <button key={e} type="button" aria-pressed={engine === e} onClick={() => { setEngine(e); setModel(MODELS[e][e === "claude" ? 1 : 0]); }} className={seg(engine === e)} style={segStyle(engine === e)}>
                {e === "claude" ? "Claude" : "Codex"}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-[13px] font-semibold uppercase tracking-[.1em]" style={{ color: "var(--muted)" }}>Модель</span>
          <div className="flex gap-1 rounded-xl p-1" style={{ background: "var(--bg)" }}>
            {models.map((m) => (
              <button key={m} type="button" aria-pressed={model === m} onClick={() => setModel(m)} className={`${seg(model === m)} font-mono`} style={segStyle(model === m)}>
                {m}
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
