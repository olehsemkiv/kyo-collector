"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Settings } from "lucide-react";
import { isSettingsPath, NAV_ITEMS, navSection } from "@/lib/nav";
import { cn } from "@/components/ui/cn";
import { NAV_ICONS } from "./nav-items";

/** Основне меню сайдбару (десктоп): іконка в «пілюлі» + підпис. */
export function SidebarNav() {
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
                className="group flex flex-col items-center gap-1 rounded-control px-1 py-1.5 text-[11px] [@media(max-height:640px)]:py-0.5 font-medium focus-visible:focus-ring"
              >
                <span
                  className={cn(
                    "flex h-8 w-11 items-center [@media(max-height:640px)]:h-7 justify-center rounded-full interactive",
                    active
                      ? "bg-accent-soft text-accent-ink"
                      : "text-subtle group-hover:bg-surface-2 group-hover:text-fg",
                  )}
                >
                  <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
                </span>
                <span className={cn("interactive", active ? "text-fg" : "text-muted group-hover:text-fg")}>
                  {item.label}
                </span>
              </Link>
            </li>
          );
        })}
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
