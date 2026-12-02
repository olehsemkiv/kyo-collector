"use client";

import { usePathname } from "next/navigation";

/** Новий key після переходу перемонтовує <details> і закриває його. Без JS — звичайний <details>. */
export function FriendsDisclosure({
  count,
  children,
}: {
  count: number | null;
  children: React.ReactNode;
}) {
  return (
    <details key={usePathname()} className="border-b border-zinc-200 bg-white px-6 xl:hidden">
      <summary className="cursor-pointer py-2 text-sm font-medium text-zinc-900">
        Друзі{count ? ` (${count})` : ""}
      </summary>
      <nav aria-label="Друзі" className="pb-3">
        {children}
      </nav>
    </details>
  );
}
