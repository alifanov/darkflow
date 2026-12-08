export const TASK_STATUSES = ["proposed", "approved", "in-progress", "in-review", "needs-human", "closed"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export function isTaskStatus(value: string): value is TaskStatus {
  return (TASK_STATUSES as readonly string[]).includes(value);
}

// Russian labels for the Web UI; the stored values stay the English keys above.
export const STATUS_LABEL_RU: Record<string, string> = {
  proposed: "предложена",
  approved: "одобрена",
  "in-progress": "в работе",
  "in-review": "на ревью",
  "needs-human": "ждёт тебя",
  closed: "закрыта",
};
export const PRIORITY_LABEL_RU: Record<string, string> = { critical: "критично", high: "высокий", medium: "средний", low: "низкий" };
export const isPriority = (v: unknown): v is string => typeof v === "string" && v in PRIORITY_LABEL_RU;

// Why a closed task is closed (Task.resolution). Metrics count only "done".
export const RESOLUTION_LABEL_RU: Record<string, string> = { done: "сделана", rejected: "отклонена", duplicate: "дубль" };
export const isResolution = (v: unknown): v is string => typeof v === "string" && v in RESOLUTION_LABEL_RU;

// One entry of Task.comments (JSON column).
export interface IssueComment {
  author?: string;
  body?: string;
  createdAt?: string;
}
