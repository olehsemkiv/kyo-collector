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

/**
 * Перемикач теми прихований до етапу 7f (інакше сторінки на старих класах
 * світилися б на темному фоні). На 7f — `true`.
 */
export const SHOW_THEME_SWITCHER = false;
