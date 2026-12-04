"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Settings } from "lucide-react";
import { isSettingsPath, NAV_ITEMS, navSection } from "@/lib/nav";
import { cn } from "@/components/ui/cn";
import { NAV_ICONS, sidebarItemClasses, sidebarLabelClasses, sidebarPillClasses } from "./nav-items";

/** Основне меню сайдбару (десктоп): іконка в «пілюлі» + підпис. `trailing` — останній пункт-кнопка («Друзі»). */
export function SidebarNav({ trailing }: { trailing?: React.ReactNode } = {}) {
  const current = navSection(usePathname());
  return (
    <nav aria-label="Основна навігація, бічна панель">
      <ul className="flex flex-col gap-1">
        {NAV_ITEMS.map((item) => {
          const Icon = NAV_ICONS[item.section];
          const active = item.section === current;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={sidebarItemClasses}
              >
                <span className={sidebarPillClasses(active)}>
                  <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
                </span>
                <span className={sidebarLabelClasses(active)}>{item.label}</span>
              </Link>
            </li>
          );
        })}
        {trailing && <li>{trailing}</li>}
      </ul>
    </nav>
  );
}

/** Налаштування: іконка внизу сайдбару. */
export function SidebarSettingsLink() {
  const active = isSettingsPath(usePathname());
  return (
    <Link
      href="/settings"
      aria-label="Налаштування"
      title="Налаштування"
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex size-10 items-center justify-center rounded-full interactive focus-visible:focus-ring",
        active ? "bg-accent-soft text-accent-ink" : "text-subtle hover:bg-surface-2 hover:text-fg",
      )}
    >
      <Settings size={20} strokeWidth={1.75} aria-hidden="true" />
    </Link>
  );
}
