"use client";

import { useState } from "react";
import type { TuningChange } from "@/lib/project-docs";

// «Откатить» a retro tuning change → an approved task for fix-issues. Leaving it is the default.
export function TuningRevertButton({ projectId, change }: { projectId: string; change: TuningChange }) {
  const [state, setState] = useState<"idle" | "busy" | number | "error">("idle");
  if (typeof state === "number") return <span className="text-sm" style={{ color: "var(--green)" }}>Откатится задачей #{state}</span>;
  return (
    <button
      type="button"
      disabled={state === "busy"}
      onClick={async () => {
        setState("busy");
        const r = await fetch(`/api/projects/${projectId}/tuning-revert`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(change),
        });
        setState(r.ok ? (await r.json()).number : "error");
      }}
      className="cursor-pointer rounded-lg px-3 py-1.5 text-sm disabled:opacity-40"
      style={{ border: "1px solid var(--border)", color: state === "error" ? "var(--red)" : "var(--text)" }}
    >
      {state === "error" ? "Не получилось — ещё раз" : "Откатить"}
    </button>
  );
}
