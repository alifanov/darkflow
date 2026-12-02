"use client";

import { useEffect, useState } from "react";

const pad = (n: number) => n.toString().padStart(2, "0");

function formatLocal(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const RTF = new Intl.RelativeTimeFormat("ru", { numeric: "auto", style: "short" });
const STEPS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["second", 60], ["minute", 60], ["hour", 24], ["day", 30], ["month", 12], ["year", Infinity],
];

// "5 мин. назад" / "через 2 ч" — the browser's own Russian wording.
function formatRelative(d: Date, now: number): string {
  let v = (d.getTime() - now) / 1000;
  if (Math.abs(v) < 5) return "только что";
  for (const [unit, size] of STEPS) {
    if (Math.abs(v) < size) return RTF.format(Math.trunc(v), unit);
    v /= size;
  }
  return "";
}

export function LocalTime({ date }: { date: string | Date }) {
  const d = typeof date === "string" ? new Date(date) : date;
  const [now, setNow] = useState(() => d.getTime());

  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  return (
    <span suppressHydrationWarning>
      {formatLocal(d)}{" "}
      <span style={{ opacity: 0.7 }}>({formatRelative(d, now)})</span>
    </span>
  );
}
