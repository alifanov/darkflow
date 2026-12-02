"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

// On/off checkbox inside a routines-list row (the row itself links to the editor).
export function RoutineToggle(p: { projectId: string; name: string; enabled: boolean; modulesIfOn: string[]; modulesIfOff: string[] }) {
  const router = useRouter();
  const [on, setOn] = useState(p.enabled);
  const [busy, setBusy] = useState(false);
  return (
    <input
      type="checkbox"
      aria-label={`${p.name}: ${on ? "выключить" : "включить"}`}
      checked={on}
      disabled={busy}
      onClick={(e) => e.stopPropagation()}
      onChange={async (e) => {
        const next = e.target.checked;
        setOn(next);
        setBusy(true);
        const r = await fetch(`/api/projects/${p.projectId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ modules: next ? p.modulesIfOn : p.modulesIfOff, routines: [{ name: p.name, enabled: next }] }),
        });
        setBusy(false);
        if (!r.ok) setOn(!next);
        router.refresh();
      }}
      className="h-[18px] w-[18px] shrink-0 cursor-pointer accent-[#6fd0dc]"
    />
  );
}
