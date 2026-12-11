"use client";

import { useState } from "react";

// «Получить сводку»: one paragraph on what got done in the period, generated on demand.
export function SummaryButton({ period }: { period: string }) {
  const [state, setState] = useState<{ busy: boolean; text?: string; error?: string }>({ busy: false });

  async function run() {
    setState({ busy: true });
    try {
      const res = await fetch(`/api/summary?period=${period}`, { method: "POST" });
      const data = await res.json();
      setState(res.ok ? { busy: false, text: data.text } : { busy: false, error: data.error ?? `HTTP ${res.status}` });
    } catch (e) {
      setState({ busy: false, error: (e as Error).message });
    }
  }

  return (
    <section className="flex flex-col gap-3 rounded-2xl p-5" style={{ background: "var(--surface)" }}>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={run}
          disabled={state.busy}
          className="rounded-lg px-3.5 py-1.5 text-sm font-semibold disabled:opacity-60"
          style={{ background: "var(--text)", color: "var(--bg)" }}
        >
          {state.busy ? "Собираю сводку…" : state.text ? "Обновить сводку" : "Получить сводку"}
        </button>
        {!state.text && !state.error && (
          <span className="text-sm" style={{ color: "var(--muted)" }}>
            Один абзац: что агенты сделали за период.
          </span>
        )}
      </div>
      {state.text && <p className="text-sm leading-relaxed">{state.text}</p>}
      {state.error && (
        <p className="text-sm" role="alert" style={{ color: "var(--red)" }}>
          Не получилось: {state.error}
        </p>
      )}
    </section>
  );
}
