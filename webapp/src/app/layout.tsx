import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import { FaviconBadge } from "@/components/FaviconBadge";
import { GlobalWorkerStatus } from "@/components/GlobalWorkerStatus";

export const metadata: Metadata = {
  title: "Dark Flow",
  description: "AI workflow dashboard",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen" style={{ background: "var(--bg)", color: "var(--text)" }}>
        <FaviconBadge />
        <header
          className="border-b px-6 py-4 flex items-center gap-3"
          style={{ borderColor: "var(--border)", background: "var(--surface)" }}
        >
          <Link
            href="/"
            className="text-lg font-semibold tracking-tight no-underline cursor-pointer hover:opacity-80 transition-opacity"
            style={{ color: "inherit" }}
          >
            ⚡ Dark Flow
          </Link>
          <nav className="flex items-center gap-4 ml-2 text-sm">
            <Link
              href="/"
              className="no-underline cursor-pointer hover:opacity-80 transition-opacity"
              style={{ color: "var(--muted)" }}
            >
              Projects
            </Link>
            <Link
              href="/summary"
              className="no-underline cursor-pointer hover:opacity-80 transition-opacity"
              style={{ color: "var(--muted)" }}
            >
              Summary
            </Link>
            <Link
              href="/approvals"
              className="no-underline cursor-pointer hover:opacity-80 transition-opacity"
              style={{ color: "var(--muted)" }}
            >
              Needs approval
            </Link>
            <Link
              href="/analytics"
              className="no-underline cursor-pointer hover:opacity-80 transition-opacity"
              style={{ color: "var(--muted)" }}
            >
              Analytics
            </Link>
            <Link
              href="/logs"
              className="no-underline cursor-pointer hover:opacity-80 transition-opacity"
              style={{ color: "var(--muted)" }}
            >
              Global logs
            </Link>
          </nav>
          <GlobalWorkerStatus />
        </header>
        <main className="px-6 py-8">{children}</main>
      </body>
    </html>
  );
}
