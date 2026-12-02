"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type Item = { href: string; label: string; count?: number; amber?: boolean };

// Client half of the sidebar: only the active-link highlight needs the pathname.
export function SidebarNav({ items, projects, pausedCount }: { items: Item[]; projects: Item[]; pausedCount: number }) {
  const path = usePathname();
  // "/" and "/projects" are parents of other routes — only an exact match lights them up,
  // so a project page highlights its own row, not «Проекты» as well.
  const isActive = (href: string) => (href === "/" || href === "/projects" ? path === href : path.startsWith(href));

  const row = (it: Item) => {
    const on = isActive(it.href);
    return (
      <Link
        key={it.href}
        href={it.href}
        aria-current={on ? "page" : undefined}
        className="nav-link flex items-center justify-between gap-2 rounded-lg px-2.5 py-2"
        style={{ background: on ? "var(--surface)" : undefined, color: on ? "var(--text)" : "var(--muted)", fontWeight: on ? 500 : 400 }}
      >
        <span className="truncate">{it.label}</span>
        {it.count ? (
          <span className="font-mono text-sm" style={{ color: it.amber ? "var(--yellow)" : "var(--muted)" }}>
            {it.count}
          </span>
        ) : null}
      </Link>
    );
  };

  return (
    <>
      <nav aria-label="Разделы" className="flex flex-col gap-0.5">
        {items.map(row)}
      </nav>
      <nav aria-label="Проекты" className="flex flex-col gap-0.5">
        <span className="px-2.5 pb-1.5 text-xs" style={{ color: "var(--muted)" }}>
          Проекты
        </span>
        {projects.map((p) => row({ ...p, amber: true }))}
        {pausedCount > 0 && row({ href: "/projects?active=inactive", label: `${pausedCount} на паузе` })}
      </nav>
    </>
  );
}
