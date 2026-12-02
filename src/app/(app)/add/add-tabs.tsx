"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/add", label: "Нова картка" },
  { href: "/add/catalog", label: "Гурти, учасниці, альбоми, теги" },
];

export function AddTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="Розділи «Додати»" className="flex flex-wrap gap-1 border-b border-zinc-200">
      {TABS.map((t) => {
        const active = pathname === t.href;
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={`-mb-px border-b-2 px-3 py-2 text-sm ${
              active
                ? "border-zinc-900 font-medium text-zinc-900"
                : "border-transparent text-zinc-600 hover:text-zinc-900"
            }`}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
