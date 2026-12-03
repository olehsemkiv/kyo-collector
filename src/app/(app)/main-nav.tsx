"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { navSection, type NavSection } from "@/lib/nav";

const ITEMS: { href: string; label: string; section: NavSection }[] = [
  { href: "/cards", label: "Колекція", section: "collection" },
  { href: "/groups", label: "Мої гурти", section: "groups" },
  { href: "/templates", label: "Темплейти", section: "templates" },
  { href: "/catalog", label: "Каталог", section: "catalog" },
  { href: "/add", label: "Додати", section: "add" },
];

export function MainNav() {
  const current = navSection(usePathname());
  return (
    <nav aria-label="Основна навігація" className="flex flex-wrap gap-x-4 gap-y-1">
      {ITEMS.map((i) => {
        const active = i.section === current;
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
