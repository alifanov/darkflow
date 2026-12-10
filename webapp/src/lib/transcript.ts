import { existsSync, readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export type Step =
  | { kind: "text"; text: string }
  | { kind: "tool"; name: string; input: string }
  | { kind: "result"; text: string; error: boolean };

const RESULT_MAX = 3000;

// Claude Code keeps every session, headless ones included, as ~/.claude/projects/<cwd-slug>/<id>.jsonl.
// ponytail: scans the project dirs per request; fine for a few hundred dirs, index by id if it ever is not.
export function findTranscript(sessionId: string): string | null {
  if (!/^[\w-]+$/.test(sessionId)) return null;
  const root = join(homedir(), ".claude", "projects");
  if (!existsSync(root)) return null;
  for (const dir of readdirSync(root)) {
    const f = join(root, dir, `${sessionId}.jsonl`);
    if (existsSync(f)) return f;
  }
  return null;
}

const flat = (c: unknown): string =>
  typeof c === "string" ? c : Array.isArray(c) ? c.map((b) => (typeof b === "string" ? b : b?.text ?? "")).join("\n") : "";

// Primary arg of a tool call, so a step reads `Bash: git status` instead of a JSON blob.
function toolInput(input: Record<string, unknown> | undefined): string {
  if (!input) return "";
  const main = input.command ?? input.file_path ?? input.pattern ?? input.url ?? input.query ?? input.description ?? input.skill;
  return typeof main === "string" ? main : JSON.stringify(input);
}

export function parseTranscript(jsonl: string): Step[] {
  const steps: Step[] = [];
  for (const line of jsonl.split("\n")) {
    if (!line.trim()) continue;
    let e;
    try {
      e = JSON.parse(line);
    } catch {
      continue;
    }
    if (e.type !== "user" && e.type !== "assistant") continue;
    const content = e.message?.content;
    // A headless run's only user text is the slash command and its expanded markdown — noise here.
    if (!Array.isArray(content)) continue;
    for (const b of content) {
      if (b.type === "text" && e.type === "assistant" && b.text?.trim()) steps.push({ kind: "text", text: b.text.trim() });
      else if (b.type === "tool_use") steps.push({ kind: "tool", name: b.name, input: toolInput(b.input) });
      else if (b.type === "tool_result") {
        const t = flat(b.content).trim();
        steps.push({ kind: "result", text: t.length > RESULT_MAX ? `${t.slice(0, RESULT_MAX)}\n… (+${t.length - RESULT_MAX} симв.)` : t, error: !!b.is_error });
      }
    }
  }
  return steps;
}

export function readTranscript(sessionId: string): Step[] | null {
  const f = findTranscript(sessionId);
  return f ? parseTranscript(readFileSync(f, "utf8")) : null;
}
