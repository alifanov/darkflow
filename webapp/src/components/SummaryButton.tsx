"use client";

import { useEffect, useState } from "react";
import { Markdown } from "@/components/Markdown";

type State = { busy: boolean; text?: string; at?: string; error?: string };

// «Получить сводку»: a per-project digest of what got done in the period, generated on demand.
// The last one per period stays in localStorage, so a reload (or a webapp restart) keeps it.
export function SummaryButton({ period }: { period: string }) {
  const key = `df-summary-${period}`;
  const [state, setState] = useState<State>({ busy: false });

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? "null");
      if (saved?.text) setState({ busy: false, text: saved.text, at: saved.at });
    } catch {}
  }, [key]);

  async function run() {
    setState((s) => ({ ...s, busy: true, error: undefined }));
    try {
      const res = await fetch(`/api/summary?period=${period}`, { method: "POST" });
      const data = await res.json();
      if (res.ok) {
        const next = { text: data.text as string, at: new Date().toISOString() };
        localStorage.setItem(key, JSON.stringify(next));
        setState({ busy: false, ...next });
      } else {
        setState((s) => ({ ...s, busy: false, error: data.error ?? `HTTP ${res.status}` }));
      }
    } catch (e) {
      setState((s) => ({ ...s, busy: false, error: (e as Error).message }));
    }
  }

  return (
    <section className="flex flex-col gap-3 rounded-2xl p-5" style={{ background: "var(--surface)" }}>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={run}
          disabled={state.busy}
          aria-busy={state.busy}
          className="rounded-lg px-3.5 py-1.5 text-sm font-semibold disabled:opacity-60"
          style={{ background: "var(--text)", color: "var(--bg)" }}
        >
          {state.busy ? "Собираю сводку…" : state.text ? "Обновить сводку" : "Получить сводку"}
        </button>
        {state.at && (
          <span className="text-sm" style={{ color: "var(--muted)" }}>
            собрана {new Date(state.at).toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
          </span>
        )}
        {!state.text && !state.error && (
          <span className="text-sm" style={{ color: "var(--muted)" }}>
            Что изменилось за период — по проектам.
          </span>
        )}
      </div>
      {state.text && (
        <div className="text-sm leading-relaxed">
          <Markdown>{state.text}</Markdown>
        </div>
      )}
      {state.error && (
        <p className="text-sm" role="alert" style={{ color: "var(--red)" }}>
          Не получилось: {state.error}
        </p>
      )}
    </section>
  );
}
