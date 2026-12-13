"use client";

import { useEffect, useState } from "react";
import { PARAMS } from "@/lib/tuning-params";

type Change = { id: string; param: string; from: number; to: number; why: string };

// One tuning change the retro made on its own: «Оставить» hides it (this browser only — keeping is
// the default anyway), «Откатить» puts the old value back in the DB at once.
export function TuningRow({ projectId, change, project }: { projectId: string; change: Change; project: string }) {
  const key = `df-keep-${change.id}`;
  const [state, setState] = useState<"idle" | "busy" | "kept" | "reverted" | "error">("idle");
  useEffect(() => {
    try {
      if (localStorage.getItem(key)) setState("kept");
    } catch {}
  }, [key]);
  if (state === "kept") return null;

  const btn = "cursor-pointer rounded-lg px-3 py-1.5 text-sm disabled:opacity-40";
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl px-4 py-3" style={{ background: "var(--surface)" }}>
      <span className="min-w-0 flex-1" title={change.why}>
        <span style={{ color: "var(--muted)" }}>{project} · </span>
        {PARAMS[change.param as keyof typeof PARAMS]?.label ?? change.param}{" "}
        <b className="font-mono">
          {change.from} → {change.to}
        </b>
      </span>
      {state === "reverted" ? (
        <span className="text-sm" style={{ color: "var(--green)" }}>
          Откачено: {change.from}
        </span>
      ) : (
        <>
          <button
            type="button"
            className={btn}
            style={{ background: "var(--surface-2)", color: "var(--text)" }}
            onClick={() => {
              try {
                localStorage.setItem(key, "1");
              } catch {}
              setState("kept");
            }}
          >
            Оставить
          </button>
          <button
            type="button"
            disabled={state === "busy"}
            aria-busy={state === "busy"}
            onClick={async () => {
              setState("busy");
              const r = await fetch(`/api/projects/${projectId}/tuning-revert`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ changeId: change.id }),
              });
              setState(r.ok ? "reverted" : "error");
            }}
            className={btn}
            style={{ border: "1px solid var(--border)", color: state === "error" ? "var(--red)" : "var(--text)" }}
          >
            {state === "error" ? "Не получилось — ещё раз" : "Откатить"}
          </button>
        </>
      )}
    </div>
  );
}
