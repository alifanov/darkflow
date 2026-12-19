"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Markdown } from "@/components/Markdown";

type Props = { id: string; number: number; repoUrl: string };

const BTN = "flex cursor-pointer items-center gap-2 rounded-[9px] px-4 py-2.5 text-[15px] disabled:opacity-50";
const PRIMARY = { background: "var(--yellow)", color: "#1a1408", fontWeight: 600 };
const GHOST = { border: "1px solid #535c69", color: "#dfe4ea" };
const ICON = {
  send: "M4 12l16-8-6 16-3-7z",
  term: "M4 17l6-5-6-5M12 19h8",
  x: "M6 6l12 12M18 6L6 18",
  yes: "M5 12l5 5 9-10",
};
const Svg = ({ d }: { d: string }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

function useAct() {
  const router = useRouter();
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  // `key` names the clicked button, so only it shows the spinner (aria-busy).
  const act = async (key: string, ...steps: (() => Promise<Response>)[]) => {
    setPending(key);
    setError("");
    try {
      for (const step of steps) {
        const r = await step();
        if (!r.ok) throw new Error((await r.text()) || r.statusText);
      }
      router.refresh();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setPending("");
    }
  };
  return { busy: !!pending, pending, error, act };
}

const post = (id: string, action: string) => () => fetch(`/api/tasks/${id}/${action}`, { method: "POST" });
const comment = (p: Props, text: string) => () =>
  fetch(`/api/tasks/${p.number}/comment?repoUrl=${encodeURIComponent(p.repoUrl)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ body: text.trim(), author: "owner" }),
  });

const LABEL = "text-[12px] font-semibold uppercase tracking-[.1em]";

// The amber «Нужно от тебя» box: a stuck agent (answer → back to work) or a gate (yes / no).
// A gate shows what is decided: `why` (Problem) and `plan` (what the agent will do) from the body.
// `context` — the agent's last comment (often an old audit note, so folded when there is a plan);
// `yes` — what «Да» will make it do.
export function NeedsYou({
  kind,
  ask,
  why,
  plan,
  noPlan,
  context,
  yes,
  ...p
}: Props & {
  kind: "stuck" | "gate";
  ask: string;
  why?: string | null;
  plan?: string | null;
  noPlan?: boolean;
  context?: string | null;
  yes?: string;
}) {
  const { busy, pending, error, act } = useAct();
  const [text, setText] = useState("");
  return (
    <section className="flex flex-col gap-3.5 rounded-[14px] p-[22px]" style={{ background: "#3a3322", border: "1px solid #6b582b" }}>
      <h2 className="text-lg font-bold" style={{ color: "#f2cf8a" }}>
        {kind === "gate" ? "Нужно твоё решение" : "Нужно от тебя"}
      </h2>
      <div className="text-[17px] font-semibold leading-relaxed">
        <Markdown>{ask}</Markdown>
      </div>
      {why && (
        <div className="flex flex-col gap-1">
          <span className={LABEL} style={{ color: "#f2cf8a" }}>Зачем</span>
          <div className="text-[15px] leading-relaxed">
            <Markdown>{why}</Markdown>
          </div>
        </div>
      )}
      {(plan || noPlan) && (
        <div className="flex flex-col gap-1">
          <span className={LABEL} style={{ color: "#f2cf8a" }}>Что сделает агент, если ответишь «Да»</span>
          <div className="text-[15px] leading-relaxed">
            {plan ? <Markdown>{plan}</Markdown> : <span style={{ color: "#d9cfb8" }}>Плана в задаче нет — агент решит сам по описанию ниже.</span>}
          </div>
        </div>
      )}
      {context && (
        <details open={!plan} className="text-sm leading-relaxed" style={{ color: "#d9cfb8" }}>
          <summary className="cursor-pointer">Последний комментарий агента</summary>
          <div className="mt-1.5">
            <Markdown>{context}</Markdown>
          </div>
        </details>
      )}
      {kind === "stuck" && (
        <>
          <label htmlFor={`ans-${p.id}`} className="sr-only">
            Ответ агенту
          </label>
          <textarea
            id={`ans-${p.id}`}
            rows={3}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Вставь сюда: данные, решение, доступ"
            className="rounded-[10px] p-3 font-mono text-sm"
            style={{ background: "var(--bg)", border: "1px solid #6b582b", color: "var(--text)", resize: "vertical" }}
          />
        </>
      )}
      <div className="flex flex-wrap gap-2">
        {kind === "stuck" ? (
          <>
            <button className={BTN} style={PRIMARY} aria-busy={pending === "send"} disabled={busy || !text.trim()} onClick={() => act("send", comment(p, text), post(p.id, "approve"))}>
              <Svg d={ICON.send} />
              Отправить агенту
            </button>
            <button className={BTN} style={GHOST} aria-busy={pending === "approve"} disabled={busy} onClick={() => act("approve", post(p.id, "approve"))} title="Вернуть в работу без ответа">
              <Svg d={ICON.yes} />
              Ещё попытка
            </button>
            <button className={BTN} style={GHOST} aria-busy={pending === "launch"} disabled={busy} onClick={() => act("launch", post(p.id, "launch"))} title="Открыть workspace в cmux с Claude">
              <Svg d={ICON.term} />
              Открыть в cmux
            </button>
          </>
        ) : (
          <>
            <button className={BTN} style={PRIMARY} aria-busy={pending === "approve"} disabled={busy} onClick={() => act("approve", post(p.id, "approve"))}>
              <Svg d={ICON.yes} />
              Да, сделать
            </button>
            <button className={BTN} style={GHOST} aria-busy={pending === "reject"} disabled={busy} onClick={() => act("reject", post(p.id, "reject"))}>
              <Svg d={ICON.x} />
              Нет, не надо
            </button>
          </>
        )}
        <button className={BTN} style={GHOST} aria-busy={pending === "close"} disabled={busy} onClick={() => act("close", post(p.id, "close"))} title="Закрыть как сделанную">
          <Svg d={ICON.yes} />
          {kind === "gate" ? "Уже сделано" : "Сделана"}
        </button>
        {kind === "stuck" && (
          <button className={BTN} style={GHOST} aria-busy={pending === "reject"} disabled={busy} onClick={() => act("reject", post(p.id, "reject"))} title="Закрыть как отменённую">
            <Svg d={ICON.x} />
            Отменить
          </button>
        )}
      </div>
      {kind === "gate" && (
        <p className="text-[13px] leading-relaxed" style={{ color: "#d9cfb8" }}>
          <b>Да, сделать</b> — {yes ?? "агент возьмёт задачу в работу"} · <b>Нет, не надо</b> — задача отменяется, агент ничего не
          делает · <b>Уже сделано</b> — закрыть без агента
        </p>
      )}
      {error && (
        <p className="text-sm" style={{ color: "var(--red)" }}>
          Не получилось: {error}
        </p>
      )}
    </section>
  );
}

// Quiet actions for a task that is not waiting on the owner.
export function TaskMenu({ id, closed }: { id: string; closed: boolean }) {
  const { busy, pending, error, act } = useAct();
  if (closed) return null;
  const small = "cursor-pointer rounded-lg px-3 py-1.5 text-sm disabled:opacity-50";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button className={small} style={GHOST} aria-busy={pending === "launch"} disabled={busy} onClick={() => act("launch", post(id, "launch"))}>
        Открыть в cmux
      </button>
      <button className={small} style={GHOST} aria-busy={pending === "close"} disabled={busy} onClick={() => act("close", post(id, "close"))} title="Закрыть как сделанную">
        ✓ Сделана
      </button>
      <button className={small} style={{ color: "var(--muted)" }} aria-busy={pending === "reject"} disabled={busy} onClick={() => act("reject", post(id, "reject"))} title="Закрыть как отменённую">
        ✕ Отменить
      </button>
      {error && (
        <span className="text-sm" style={{ color: "var(--red)" }}>
          {error}
        </span>
      )}
    </div>
  );
}

export function CommentBox(p: Props) {
  const { busy, pending, act } = useAct();
  const [text, setText] = useState("");
  return (
    <div className="flex items-stretch gap-2.5">
      <label htmlFor={`c-${p.id}`} className="sr-only">
        Новый комментарий
      </label>
      <textarea
        id={`c-${p.id}`}
        rows={2}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Написать комментарий"
        className="flex-1 rounded-[10px] p-3 text-[15px]"
        style={{ background: "var(--surface)", border: "1px solid #535c69", color: "var(--text)", resize: "vertical" }}
      />
      <button
        type="button"
        aria-label="Отправить комментарий"
        aria-busy={pending === "send"}
        disabled={busy || !text.trim()}
        onClick={async () => (await act("send", comment(p, text))) && setText("")}
        className="grid w-11 shrink-0 cursor-pointer place-items-center rounded-[10px] disabled:opacity-50"
        style={{ background: "var(--surface-2)", border: "1px solid #535c69", color: "var(--text)" }}
      >
        <Svg d={ICON.send} />
      </button>
    </div>
  );
}
