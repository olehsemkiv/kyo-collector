import { GalleryVerticalEnd, House, LayoutTemplate, BookOpen, SquarePlus, UsersRound, type LucideIcon } from "lucide-react";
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
