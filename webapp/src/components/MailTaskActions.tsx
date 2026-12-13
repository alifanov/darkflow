"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

// Buttons on an email-born task: reply (worker sends the draft verbatim), fix (code change), done, cancel.
export function MailTaskActions({ issueId, closed, hasDraft }: { issueId: string; closed: boolean; hasDraft: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState(""); // the clicked button, for its spinner
  const busy = !!pending;
  const [error, setError] = useState(false);
  const go = (path: string, body?: { action: string }) => async () => {
    setPending(body?.action ?? path);
    const res = await fetch(`/api/tasks/${issueId}/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body ?? {}),
    });
    setPending("");
    setError(!res.ok);
    if (res.ok) router.refresh();
  };
  if (closed) return null;
  const btn = "cursor-pointer rounded-lg px-3.5 py-1.5 text-sm disabled:opacity-40";
  return (
    <div className="flex flex-wrap items-center gap-2">
      {hasDraft && <button type="button" aria-busy={pending === "reply"} disabled={busy} onClick={go("approve", { action: "reply" })} className={`${btn} font-semibold`} style={{ background: "var(--accent)", color: "#0f2326" }} title="Воркер отправит черновик ответа как есть">
        Отправить ответ
      </button>}
      <button type="button" aria-busy={pending === "fix"} disabled={busy} onClick={go("approve", { action: "fix" })} className={btn} style={{ border: "1px solid var(--border)", color: "var(--text)" }} title="fix-issues возьмёт задачу и поправит код">
        Починить
      </button>
      <button type="button" aria-busy={pending === "close"} disabled={busy} onClick={go("close")} className={btn} style={{ border: "1px solid var(--border)", color: "var(--text)" }} title="Закрыть как сделанную">
        Сделана
      </button>
      <button type="button" aria-busy={pending === "reject"} disabled={busy} onClick={go("reject")} className={btn} style={{ color: "var(--muted)" }} title="Закрыть как отменённую">
        Отменить
      </button>
      {error && <span className="text-sm" style={{ color: "var(--red)" }}>Не получилось</span>}
    </div>
  );
}
