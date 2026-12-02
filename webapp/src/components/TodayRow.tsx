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
  chip: string;
  icon: string;
};

const BTN = "flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm cursor-pointer disabled:opacity-50";
const ICON = {
  yes: "M5 12l5 5 9-10",
  no: "M6 6l12 12M18 6L6 18",
  reply: "M4 12l16-8-6 16-3-7z",
  retry: "M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5",
};

function Svg({ d, size = 15 }: { d: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

// One question for the owner: a gate (yes / no) or a stuck agent (answer it / retry / close).
// Every button is an answer that moves the task — nothing here is a status switch.
export function TodayRow({ item }: { item: TodayItem }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [replying, setReplying] = useState(false);
  const [text, setText] = useState("");

  const act = async (...steps: (() => Promise<Response>)[]) => {
    setBusy(true);
    try {
      for (const step of steps) {
        const r = await step();
        if (!r.ok) throw new Error(await r.text());
      }
      router.refresh();
    } catch (e) {
      alert(`Не получилось: ${e instanceof Error ? e.message : e}`);
    } finally {
      setBusy(false);
    }
  };
  const post = (action: "approve" | "reject" | "close") => () => fetch(`/api/issues/${item.id}/${action}`, { method: "POST" });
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
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg" style={{ background: "#3a3322", color: "#f2cf8a" }}>
          <Svg d={item.icon} size={17} />
        </span>
        <a href={`/tasks/${item.id}`} className="min-w-0 flex-[1_1_280px] leading-snug hover:underline" style={{ color: "var(--text)" }}>
          {item.question}
        </a>
        <span className="rounded-full px-2.5 py-0.5 text-xs" style={{ background: "#3a3322", color: "#f2cf8a" }}>
          {item.chip}
        </span>
        <span className="font-mono text-xs" style={{ color: "var(--muted)" }}>
          {item.project} #{item.number}
        </span>
        <div className="flex gap-1.5">
          {item.kind === "gate" ? (
            <>
              <button className={BTN} style={primary} disabled={busy} onClick={() => act(post("approve"))}>
                <Svg d={ICON.yes} />Да
              </button>
              <button className={BTN} style={ghost} disabled={busy} onClick={() => act(post("reject"))}>
                <Svg d={ICON.no} />Нет
              </button>
            </>
          ) : (
            <>
              <button className={BTN} style={primary} disabled={busy} onClick={() => setReplying((v) => !v)}>
                <Svg d={ICON.reply} />Ответить
              </button>
              <button className={BTN} style={ghost} disabled={busy} onClick={() => act(post("approve"))} title="Вернуть в работу без ответа">
                <Svg d={ICON.retry} />Ещё попытка
              </button>
              <button className={BTN} style={ghost} disabled={busy} onClick={() => act(post("close"))}>
                <Svg d={ICON.no} />Закрыть
              </button>
            </>
          )}
        </div>
      </div>
      {replying && (
        <div className="flex items-end gap-2">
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
            disabled={busy || !text.trim()}
            onClick={() => act(comment, post("approve"))}
            title="Комментарий агенту и задача обратно в работу"
          >
            <Svg d={ICON.reply} />Отправить агенту
          </button>
        </div>
      )}
    </div>
  );
}
