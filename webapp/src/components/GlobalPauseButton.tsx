"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

// One switch for every project: no new agent runs, no merges. Probes keep running.
export function GlobalPauseButton({ paused }: { paused: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const toggle = async () => {
    if (!paused && !confirm("Pause Dark Flow for ALL projects? Running routines finish; nothing new starts and nothing is merged.")) return;
    setBusy(true);
    try {
      await fetch("/api/settings/pause", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paused: !paused }),
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      onClick={toggle}
      disabled={busy}
      className="text-xs px-2 py-1 rounded cursor-pointer font-semibold"
      style={{
        border: "1px solid var(--border)",
        background: paused ? "var(--red)" : "var(--surface)",
        color: paused ? "#fff" : "var(--muted)",
      }}
      title={paused ? "Everything is paused — click to resume" : "Pause every project"}
    >
      {paused ? "⏸ Paused — resume" : "⏸ Pause all"}
    </button>
  );
}
