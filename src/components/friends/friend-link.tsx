"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { activeUsernameFromPath, type Friend } from "@/lib/friends/list";
import { profileHref } from "@/lib/friends/links";
import { cn } from "@/components/ui/cn";

/** Стан «цей друг відкритий»: "page" лише на самому профілі, на підсторінках — "true". */
function useFriendActive(friend: Friend) {
  const pathname = usePathname();
  const active = activeUsernameFromPath(pathname) === friend.username;
  const exact = /^\/u\/[^/]+\/?$/.test(pathname);
  return { active, current: active ? (exact ? ("page" as const) : ("true" as const)) : undefined };
}

/** Рядок друга в списку (мобільна панель «Друзі»). */
export function FriendLink({ friend, children }: { friend: Friend; children: React.ReactNode }) {
  const { active, current } = useFriendActive(friend);
  return (
    <Link
      href={profileHref(friend.username)}
      aria-current={current}
      className={cn(
        "flex items-center gap-3 rounded-control px-2 py-1.5 interactive hover:bg-surface-2 focus-visible:focus-ring",
        active && "bg-accent-soft",
      )}
    >
      {children}
    </Link>
  );
}

/** Аватарка друга в сайдбарі: активний — кільце акценту. */
export function SidebarFriendLink({
  friend,
  counts,
  avatar,
  name,
}: {
  friend: Friend;
  counts: string;
  avatar: React.ReactNode;
  name: string;
}) {
  const { active, current } = useFriendActive(friend);
  return (
    <Link
      href={profileHref(friend.username)}
      aria-current={current}
      className="group flex flex-col items-center gap-1 rounded-control px-1 py-1 text-[11px] focus-visible:focus-ring"
    >
      <span
        aria-hidden="true"
        title={`${name}, ${counts}`}
        className={cn(
          "rounded-full interactive",
          active
            ? "ring-2 ring-accent ring-offset-2 ring-offset-surface"
            : "ring-1 ring-transparent group-hover:ring-line-strong group-hover:ring-offset-2 group-hover:ring-offset-surface",
        )}
      >
        {avatar}
      </span>
      <span aria-hidden="true" title={`${name}, ${counts}`} className={cn("block w-full truncate text-center interactive", active ? "text-fg" : "text-muted group-hover:text-fg")}>
        {name}
      </span>
      <span className="sr-only">
        {name}, {counts}
      </span>
    </Link>
  );
}
