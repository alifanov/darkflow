"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

// One switch for every project: no new agent runs, no merges. Probes keep running.
export function GlobalPauseButton({ paused }: { paused: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const toggle = async () => {
    if (!paused && !confirm("Остановить автопилот во всех проектах? Идущие рутины доработают, новые не стартуют, ничего не мержится.")) return;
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
      className="text-sm px-3 py-2 rounded-lg cursor-pointer font-medium"
      style={{
        border: `1px solid ${paused ? "var(--red)" : "var(--border)"}`,
        background: paused ? "var(--red)" : "var(--surface)",
        color: paused ? "#1a1408" : "var(--red)",
      }}
      title={paused ? "Всё на паузе — нажми, чтобы включить" : "Остановить все проекты"}
    >
      {paused ? "⏸ На паузе — включить" : "⏸ Остановить автопилот"}
    </button>
  );
}
