"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { activeUsernameFromPath, type FriendRow } from "@/lib/friends/list";
import { profileHref } from "@/lib/friends/links";
import { cn } from "@/components/ui/cn";

/** Стан «цей друг відкритий»: "page" лише на самому профілі, на підсторінках — "true". */
function useFriendActive(friend: FriendRow) {
  const pathname = usePathname();
  const active = activeUsernameFromPath(pathname) === friend.username;
  const exact = /^\/u\/[^/]+\/?$/.test(pathname);
  return { active, current: active ? (exact ? ("page" as const) : ("true" as const)) : undefined };
}

/** Рядок друга в списку (поповер «Друзі»). */
export function FriendLink({ friend, children }: { friend: FriendRow; children: React.ReactNode }) {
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
