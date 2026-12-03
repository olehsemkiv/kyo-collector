"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV_ITEMS, navSection } from "@/lib/nav";
import { cn } from "@/components/ui/cn";
import { NAV_ICONS } from "./nav-items";

/** Нижня панель (< md): 6 пунктів, із запасом під safe-area. */
export function MobileNav() {
  const current = navSection(usePathname());
  return (
    <nav
      aria-label="Основна навігація, нижня панель"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="grid h-16 grid-cols-6">
        {NAV_ITEMS.map((item) => {
          const Icon = NAV_ICONS[item.section];
          const active = item.section === current;
          return (
            <li key={item.href} className="min-w-0">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className="group flex h-full flex-col items-center justify-center gap-0.5 text-[10px] font-medium focus-visible:focus-ring"
              >
                <span
                  className={cn(
                    "flex h-7 w-12 items-center justify-center rounded-full interactive",
                    active ? "bg-accent-soft text-accent-ink" : "text-subtle group-hover:bg-surface-2",
                  )}
                >
                  <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
                </span>
                <span className={cn("max-w-full truncate", active ? "text-fg" : "text-muted")}>
                  {item.shortLabel}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function MobileNavFallback() {
  return <div aria-hidden="true" className="fixed inset-x-0 bottom-0 z-30 h-[calc(4rem+env(safe-area-inset-bottom))] border-t border-line bg-surface md:hidden" />;
}
