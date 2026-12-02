"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Mode = "ask" | "gates" | "pause";
const MODES: { mode: Mode; label: string; hint: string }[] = [
  { mode: "ask", label: "Спрашивать всё", hint: "Каждое улучшение ждёт твоего «Да»; инциденты по-прежнему чинит сразу" },
  { mode: "gates", label: "Только гейты", hint: "Сам делает всё, кроме 6 гейтов: деньги, слова от твоего имени, данные, юридическое, правила, направление" },
  { mode: "pause", label: "Пауза", hint: "Ни одна рутина проекта не запускается; ничего не удаляется" },
];

// A project's autopilot mode, stored in existing fields: pause = active false,
// ask everything = autoApproveWeekly 0, gates only = a weekly cap above 0.
export function AutopilotMode({ projectId, mode, cap }: { projectId: string; mode: Mode; cap: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const set = async (m: Mode) => {
    if (m === mode) return;
    setBusy(true);
    const body =
      m === "pause" ? { active: false } : m === "ask" ? { active: true, autoApproveWeekly: 0 } : { active: true, autoApproveWeekly: cap > 0 ? cap : 5 };
    await fetch(`/api/projects/${projectId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    setBusy(false);
    router.refresh();
  };
  return (
    <div role="radiogroup" aria-label="Режим автопилота" className="flex gap-1 rounded-xl p-1" style={{ background: "var(--bg)" }}>
      {MODES.map((m) => {
        const on = m.mode === mode;
        return (
          <button
            key={m.mode}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={busy}
            title={m.hint}
            onClick={() => set(m.mode)}
            className="cursor-pointer rounded-lg px-3 py-1.5 text-sm disabled:opacity-50"
            style={{
              background: on ? (m.mode === "pause" ? "#3a3322" : "var(--surface-2)") : "transparent",
              color: on ? (m.mode === "pause" ? "#f2cf8a" : "var(--text)") : "var(--muted)",
              fontWeight: on ? 600 : 400,
            }}
          >
            {m.label}
          </button>
        );
      })}
    </div>
  );
}

// «Задач в неделю без тебя»: − / + on autoApproveWeekly (0 would mean «Спрашивать всё»).
export function CapStepper({ projectId, cap, used }: { projectId: string; cap: number; used: number }) {
  const router = useRouter();
  const [n, setN] = useState(cap);
  const save = async (next: number) => {
    setN(next);
    await fetch(`/api/projects/${projectId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ autoApproveWeekly: next }) });
    router.refresh();
  };
  const btn = "grid h-10 w-10 cursor-pointer place-items-center rounded-lg text-xl disabled:opacity-40";
  return (
    <section className="flex flex-wrap items-center gap-5 rounded-2xl px-5 py-4" style={{ background: "var(--surface)" }}>
      <span className="text-[15px]">Задач в неделю без тебя</span>
      <div className="flex items-center gap-2">
        <button type="button" aria-label="Меньше" disabled={n <= 1} onClick={() => save(n - 1)} className={btn} style={{ background: "var(--surface-2)" }}>
          −
        </button>
        <span className="w-10 text-center font-mono text-2xl">{n}</span>
        <button type="button" aria-label="Больше" disabled={n >= 50} onClick={() => save(n + 1)} className={btn} style={{ background: "var(--surface-2)" }}>
          +
        </button>
      </div>
      <span className="text-sm" style={{ color: used >= n ? "var(--yellow)" : "var(--muted)" }}>
        занято {used} из {n}
      </span>
    </section>
  );
}

// Revert icon + «не согласен» on a task the loop shipped without the owner.
export function DoneActions({ issueId, disputed }: { issueId: string; disputed: boolean }) {
  const [state, setState] = useState<"idle" | "busy" | "disputed" | number | "error">(disputed ? "disputed" : "idle");
  const call = (path: "revert" | "dispute") => async () => {
    setState("busy");
    const r = await fetch(`/api/issues/${issueId}/${path}`, { method: "POST" });
    if (!r.ok) return setState("error");
    setState(path === "revert" ? (await r.json()).number : "disputed");
  };
  if (typeof state === "number") return <span className="text-xs" style={{ color: "var(--green)" }}>откат — задача #{state}</span>;
  if (state === "disputed") return <span className="text-xs" style={{ color: "var(--yellow)" }}>не согласен — retro учтёт</span>;
  return (
    <span className="flex shrink-0 items-center gap-1">
      <button
        type="button"
        disabled={state === "busy"}
        onClick={call("dispute")}
        className="cursor-pointer rounded-lg px-2 py-1 text-xs disabled:opacity-40"
        style={{ color: state === "error" ? "var(--red)" : "var(--muted)" }}
        title="Оставить как есть, но отметить для retro"
      >
        {state === "error" ? "Не получилось" : "не согласен"}
      </button>
      <button
        type="button"
        disabled={state === "busy"}
        onClick={call("revert")}
        aria-label="Откатить"
        title="Откатить изменения через git revert"
        className="grid h-8 w-8 cursor-pointer place-items-center rounded-lg disabled:opacity-40"
        style={{ color: "var(--muted)" }}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5" />
        </svg>
      </button>
    </span>
  );
}
