"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Props = { repoUrl: string; obsKey: string; title: string; note: string | null; hasHypothesis: boolean };

// Promote an observation by hand: a task (approved — the owner's click is the approval) or a
// hypothesis. The first line of the text is the task title / the bet; the observation is linked
// through `obs`, exactly like `df task create --obs` / `df hyp create --obs`.
export function ObservationActions(p: Props) {
  const router = useRouter();
  const [text, setText] = useState(p.title);
  const [state, setState] = useState<"idle" | "busy" | "error" | string>("idle");
  const [clicked, setClicked] = useState(""); // the clicked button, for its spinner

  async function create(kind: "task" | "hypothesis") {
    setState("busy");
    setClicked(kind);
    const line = text.trim().split("\n")[0].slice(0, 200);
    const rest = text.trim().split("\n").slice(1).join("\n").trim();
    const r =
      kind === "task"
        ? await fetch("/api/tasks", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              repoUrl: p.repoUrl,
              title: line,
              status: "approved",
              source: "manual",
              obs: p.obsKey,
              body: [rest, "", "---", `From observation \`${p.obsKey}\`${p.note ? ` — last seen: ${p.note.slice(0, 2000)}` : ""}`].join("\n").trim(),
            }),
          })
        : await fetch("/api/hypotheses", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ repoUrl: p.repoUrl, bet: line, notes: rest, source: `observation ${p.obsKey}`, obs: p.obsKey }),
          });
    if (!r.ok) return setState("error");
    const j = await r.json();
    setState(kind === "task" ? `Задача #${j.number} создана и одобрена` : `Гипотеза ${j.key} создана`);
    router.refresh();
  }

  const btn = "cursor-pointer rounded-[9px] px-4 py-2.5 text-[15px] font-semibold disabled:opacity-50";
  return (
    <section className="flex flex-col gap-3 rounded-[14px] p-5" style={{ background: "var(--surface)" }}>
      <label htmlFor="obs-promote" className="text-sm" style={{ color: "var(--muted)" }}>
        Первая строка станет названием задачи или ставкой гипотезы
      </label>
      <textarea
        id="obs-promote"
        rows={2}
        value={text}
        onChange={(e) => setText(e.target.value)}
        className="rounded-[10px] p-3 text-[15px]"
        style={{ background: "var(--bg)", border: "1px solid var(--border)", color: "var(--text)", resize: "vertical" }}
      />
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" aria-busy={state === "busy" && clicked === "task"} disabled={state === "busy" || !text.trim()} onClick={() => create("task")} className={btn} style={{ background: "var(--yellow)", color: "#1a1408" }}>
          Создать задачу
        </button>
        {!p.hasHypothesis && (
          <button type="button" aria-busy={state === "busy" && clicked === "hypothesis"} disabled={state === "busy" || !text.trim()} onClick={() => create("hypothesis")} className={btn} style={{ background: "var(--accent)", color: "#0b1220" }}>
            Создать гипотезу
          </button>
        )}
        {state === "error" && (
          <span className="text-sm" style={{ color: "var(--red)" }}>
            Не получилось
          </span>
        )}
        {state !== "idle" && state !== "busy" && state !== "error" && (
          <span className="text-sm" style={{ color: "var(--green)" }}>
            {state}
          </span>
        )}
      </div>
    </section>
  );
}
