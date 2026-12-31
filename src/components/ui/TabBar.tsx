"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Today, Path, Phrases, Progress (plan 10.0). Hidden during calls and card sets. */
const TABS = [
  { href: "/today", label: "Today" },
  { href: "/path", label: "Path" },
  { href: "/phrases", label: "Phrases" },
  { href: "/progress", label: "Progress" },
] as const;

export function TabBar() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-card pb-[env(safe-area-inset-bottom)]">
      <ul className="mx-auto flex max-w-2xl">
        {TABS.map((tab) => {
          const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`);
          return (
            <li key={tab.href} className="flex-1">
              <Link
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-14 items-center justify-center text-sm font-medium ${active ? "text-blue" : "text-muted"}`}
              >
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
