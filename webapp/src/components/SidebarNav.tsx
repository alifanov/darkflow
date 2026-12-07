"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type Item = { href: string; label: string; count?: number; amber?: boolean };

// Client half of the sidebar: only the active-link highlight needs the pathname.
export function SidebarNav({ items }: { items: Item[] }) {
  const path = usePathname();
  // "/" is the parent of every route — only an exact match lights it up. A project page
  // (/projects/<id>) lights up «Проекты».
  const isActive = (href: string) => (href === "/" ? path === href : path.startsWith(href));

  return (
    <nav aria-label="Разделы" className="flex flex-col gap-0.5">
      {items.map((it) => {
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
      })}
    </nav>
  );
}
