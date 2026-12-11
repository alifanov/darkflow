"use client";

import { ResponsiveContainer, BarChart, Bar, XAxis, Tooltip, Cell, ReferenceLine } from "recharts";
import { formatUsd } from "@/lib/money";

export type WeekPoint = { week: string; profit: number | null };

const GREEN = "#6fcf97";
const RED = "#f6a49b";
const MUTED = "#8b949e";
const BORDER = "#454c58";

// Weekly profit for one project card: one bar per 7-day window, oldest → newest.
export function ProfitWeeksChart({ data }: { data: WeekPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height={90}>
      <BarChart data={data} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
        <XAxis dataKey="week" tick={{ fill: MUTED, fontSize: 10 }} stroke={BORDER} tickLine={false} interval="preserveStartEnd" />
        <ReferenceLine y={0} stroke={BORDER} />
        <Tooltip
          cursor={{ fill: "rgba(255,255,255,.05)" }}
          contentStyle={{ background: "#363c46", border: `1px solid ${BORDER}`, borderRadius: 8, fontSize: 12 }}
          labelStyle={{ color: MUTED }}
          labelFormatter={(w) => `неделя до ${w}`}
          formatter={(v) => [v == null ? "нет данных" : formatUsd(Number(v)), "прибыль"]}
        />
        <Bar dataKey="profit" radius={[3, 3, 0, 0]}>
          {data.map((d) => (
            <Cell key={d.week} fill={(d.profit ?? 0) < 0 ? RED : GREEN} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
