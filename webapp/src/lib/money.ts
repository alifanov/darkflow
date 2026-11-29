/** "$1,234.50" / "−$12" / "—" for unknown. Snapshot amounts are USD (see /api/ingest). */
export function formatUsd(v: number | null | undefined): string {
  if (v == null) return "—";
  const abs = Math.abs(v).toLocaleString("en-US", { maximumFractionDigits: 2 });
  return `${v < 0 ? "−" : ""}$${abs}`;
}
