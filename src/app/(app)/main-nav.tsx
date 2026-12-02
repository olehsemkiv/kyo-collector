"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/cards", label: "Колекція", match: (p: string) => p.startsWith("/cards") || (p.startsWith("/u/") && p.endsWith("/collection")) },
  { href: "/catalog", label: "Каталог", match: (p: string) => p.startsWith("/catalog") },
  { href: "/add", label: "Додати", match: (p: string) => p.startsWith("/add") },
];

export function MainNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Основна навігація" className="flex gap-4">
      {ITEMS.map((i) => {
        const active = i.match(pathname);
        return (
          <Link
            key={i.href}
            href={i.href}
            aria-current={active ? "page" : undefined}
            className={`text-sm ${
              active ? "font-medium text-zinc-900 underline underline-offset-4" : "text-zinc-600 hover:text-zinc-900"
            }`}
          >
            {i.label}
          </Link>
        );
      })}
    </nav>
  );
}
