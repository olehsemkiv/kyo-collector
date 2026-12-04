"use client";

import { usePathname } from "next/navigation";
import { activeFriendUsername } from "@/lib/friends/list";
import { cn } from "@/components/ui/cn";
import {
  FRIENDS_NAV,
  sidebarLabelClasses,
  sidebarPillClasses,
} from "@/app/(app)/nav-items";

/**
 * Вміст `<summary>` пункту «Друзі»: підсвічується на сторінках `/u/<друг>/…`.
 * Доступна назва береться з видимого тексту; `aria-expanded` дає нативний `<details>`.
 */
export function FriendsMenuTrigger({
  placement,
  friendUsernames,
  count,
}: {
  placement: "sidebar" | "header";
  friendUsernames: readonly string[];
  /** Кількість друзів для шапки; null — не показувати (помилка/порожньо). */
  count: number | null;
}) {
  const active = activeFriendUsername(usePathname(), friendUsernames) !== null;
  const Icon = FRIENDS_NAV.icon;
  const hint = active ? <span className="sr-only">, переглядаєте профіль друга</span> : null;

  if (placement === "sidebar") {
    return (
      <>
        <span className={sidebarPillClasses(active, true)}>
          <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
        </span>
        <span className={sidebarLabelClasses(active, true)}>{FRIENDS_NAV.label}</span>
        {hint}
      </>
    );
  }
  return (
    <span
      className={cn(
        "flex h-9 items-center gap-2 rounded-full px-3 text-sm font-medium interactive",
        active
          ? "bg-accent-soft text-accent-ink"
          : "text-muted group-hover:bg-surface-2 group-hover:text-fg group-open/menu:bg-surface-2 group-open/menu:text-fg",
      )}
    >
      <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
      <span>
        {FRIENDS_NAV.label}
        {count ? ` (${count})` : ""}
      </span>
      {hint}
    </span>
  );
}
