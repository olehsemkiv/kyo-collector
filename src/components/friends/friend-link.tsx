"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { activeUsernameFromPath, type Friend } from "@/lib/friends/list";
import { profileHref } from "@/lib/friends/links";

export function FriendLink({ friend, children }: { friend: Friend; children: React.ReactNode }) {
  const pathname = usePathname();
  const active = activeUsernameFromPath(pathname) === friend.username;
  // "page" лише на самій сторінці профілю; на підсторінках (/u/x/collection) — "true".
  const exact = /^\/u\/[^/]+\/?$/.test(pathname);
  return (
    <Link
      href={profileHref(friend.username)}
      aria-current={active ? (exact ? "page" : "true") : undefined}
      className={`flex items-center gap-3 rounded-md px-2 py-1.5 hover:bg-zinc-100 ${
        active ? "bg-zinc-200" : ""
      }`}
    >
      {children}
    </Link>
  );
}
