// The six gates of docs/auto-approve.md — the only reasons a task waits for the owner.
export const GATES = {
  money: "Деньги",
  "public-words": "Слова от твоего имени",
  data: "Удаление данных",
  legal: "Юридическое",
  "system-rules": "Правила системы",
  direction: "Направление продукта",
} as const;

export type Gate = keyof typeof GATES;

export const isGate = (v: unknown): v is Gate => typeof v === "string" && v in GATES;
