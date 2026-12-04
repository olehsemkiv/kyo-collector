import { GalleryVerticalEnd, House, LayoutTemplate, BookOpen, SquarePlus, Users, UsersRound, type LucideIcon } from "lucide-react";
import type { NavSection } from "@/lib/nav";

/** Іконки розділів меню (мапа з docs/design.md). */
export const NAV_ICONS: Record<NavSection, LucideIcon> = {
  home: House,
  collection: GalleryVerticalEnd,
  groups: UsersRound,
  templates: LayoutTemplate,
  catalog: BookOpen,
  add: SquarePlus,
};

/** Пункт «Друзі» (поповер, а не розділ): іконка з docs/design.md §7. */
export const FRIENDS_NAV = { label: "Друзі", icon: Users } as const;

/** Спільні класи пункту сайдбару: однакові для `Link` розділу і кнопки «Друзі». */
export const sidebarItemClasses =
  "group flex flex-col items-center gap-1 rounded-control px-1 py-1.5 text-[11px] [@media(max-height:640px)]:py-0.5 font-medium focus-visible:focus-ring";

/** «Пілюля» з іконкою; `open` — стан відкритого поповера (лише для кнопки). */
export function sidebarPillClasses(active: boolean, withOpen = false): string {
  const base =
    "flex h-8 w-11 items-center [@media(max-height:640px)]:h-7 justify-center rounded-full interactive";
  if (active) return `${base} bg-accent-soft text-accent-ink`;
  return `${base} text-subtle group-hover:bg-surface-2 group-hover:text-fg${
    withOpen ? " group-open/menu:bg-surface-2 group-open/menu:text-fg" : ""
  }`;
}

export function sidebarLabelClasses(active: boolean, withOpen = false): string {
  const base = "interactive";
  if (active) return `${base} text-fg`;
  return `${base} text-muted group-hover:text-fg${withOpen ? " group-open/menu:text-fg" : ""}`;
}
