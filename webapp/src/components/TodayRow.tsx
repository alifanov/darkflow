"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export type TodayItem = {
  id: string;
  number: number;
  repoUrl: string;
  project: string;
  kind: "gate" | "stuck";
  question: string;
  label: string;
  action: "yesno" | "paste" | "open";
  icon: string;
};

const BTN = "flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm cursor-pointer disabled:opacity-50";
const ICON = {
  yes: "M5 12l5 5 9-10",
  no: "M6 6l12 12M18 6L6 18",
  reply: "M4 12l16-8-6 16-3-7z",
  paste: "M9 4h6v3H9zM7 5H5v15h14V5h-2",
  open: "M7 17L17 7M9 7h8v8",
};

function Svg({ d, size = 15 }: { d: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

// One question for the owner: a gate (yes / no), a stuck agent (paste the answer) or a failed
// review (open the task). Retry / close live on the task page.
export function TodayRow({ item }: { item: TodayItem }) {
  const router = useRouter();
  const [pending, setPending] = useState(""); // the clicked button, for its spinner
  const busy = !!pending;
  const [replying, setReplying] = useState(false);
  const [text, setText] = useState("");

  const act = async (key: string, ...steps: (() => Promise<Response>)[]) => {
    setPending(key);
    try {
      for (const step of steps) {
        const r = await step();
        if (!r.ok) throw new Error(await r.text());
      }
      router.refresh();
    } catch (e) {
      alert(`Не получилось: ${e instanceof Error ? e.message : e}`);
    } finally {
      setPending("");
    }
  };
  const post = (action: "approve" | "reject") => () => fetch(`/api/tasks/${item.id}/${action}`, { method: "POST" });
  const comment = () =>
    fetch(`/api/tasks/${item.number}/comment?repoUrl=${encodeURIComponent(item.repoUrl)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: text.trim(), author: "owner" }),
    });

  const primary = { background: "var(--yellow)", color: "#1a1408", fontWeight: 600 };
  const ghost = { border: "1px solid var(--border)", color: "var(--text)" };

  return (
    <div className="flex flex-col gap-3 rounded-xl px-4 py-3.5" style={{ background: "var(--surface)" }}>
      <div className="flex flex-wrap items-center gap-3.5">
        <span title={item.label} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg" style={{ background: "#3a3322", color: "#f2cf8a" }}>
          <Svg d={item.icon} size={17} />
        </span>
        <a href={`/tasks/${item.id}`} className="min-w-0 flex-[1_1_280px] leading-snug hover:underline" style={{ color: "var(--text)" }}>
          {item.question}
        </a>
        <span className="font-mono text-xs" style={{ color: "var(--muted)" }}>
          {item.project} #{item.number}
        </span>
        <div className="flex gap-1.5">
          {item.action === "yesno" ? (
            <>
              <button className={BTN} style={primary} aria-busy={pending === "approve"} disabled={busy} onClick={() => act("approve", post("approve"))}>
                <Svg d={ICON.yes} />Да
              </button>
              <button className={BTN} style={ghost} aria-busy={pending === "reject"} disabled={busy} onClick={() => act("reject", post("reject"))}>
                <Svg d={ICON.no} />Нет
              </button>
            </>
          ) : item.action === "paste" ? (
            <button className={BTN} style={primary} disabled={busy} onClick={() => setReplying((v) => !v)}>
              <Svg d={ICON.paste} />Вставить
            </button>
          ) : (
            <a href={`/tasks/${item.id}`} className={BTN} style={ghost}>
              <Svg d={ICON.open} />Открыть
            </a>
          )}
        </div>
      </div>
      {replying && (
        <div className="flex items-stretch gap-2">
          <label htmlFor={`reply-${item.id}`} className="sr-only">
            Ответ агенту
          </label>
          <textarea
            id={`reply-${item.id}`}
            rows={2}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Что нужно агенту: данные, решение, доступ"
            className="flex-1 rounded-lg px-3 py-2 text-sm font-mono"
            style={{ background: "var(--bg)", border: "1px solid var(--border)", color: "var(--text)" }}
          />
          <button
            className={BTN}
            style={primary}
            aria-busy={pending === "send"}
            disabled={busy || !text.trim()}
            onClick={() => act("send", comment, post("approve"))}
            title="Комментарий агенту и задача обратно в работу"
          >
            <Svg d={ICON.reply} />Отправить агенту
          </button>
        </div>
      )}
    </div>
  );
}
