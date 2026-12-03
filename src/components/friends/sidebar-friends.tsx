import { Users } from "lucide-react";
import { getCurrentUserIdSafe } from "@/lib/auth/dal";
import { sortFriends } from "@/lib/friends/list";
import { listFriends } from "@/lib/friends/queries";
import { countsLabel } from "@/lib/stats/slices";
import { Avatar } from "@/components/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { SidebarFriendLink } from "./friend-link";

export function SidebarFriendsSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col items-center gap-3 py-2">
      {[0, 1].map((i) => (
        <Skeleton key={i} className="size-9 rounded-full" />
      ))}
    </div>
  );
}

/** Аватарки інших користувачів (без мене) у сайдбарі. Не кидає (listFriends/getCurrentUserIdSafe безпечні). */
export async function SidebarFriends() {
  const [meId, res] = await Promise.all([getCurrentUserIdSafe(), listFriends()]);
  if (res.error || meId === null) {
    return (
      <p className="px-1 text-center text-[11px] leading-tight text-muted">Друзі недоступні</p>
    );
  }
  const others = sortFriends(res.items, meId).filter((f) => !f.isMe);
  if (others.length === 0) return null;
  return (
    <nav aria-label="Друзі" className="flex flex-col items-center gap-1">
      <Users size={16} strokeWidth={1.75} aria-hidden="true" className="text-subtle" />
      <ul className="flex w-full flex-col items-center gap-1">
        {others.map((f) => (
          <li key={f.id} className="w-full">
            <SidebarFriendLink
              friend={f}
              counts={countsLabel(f)}
              avatar={<Avatar url={f.avatar_url} name={f.display_name} size={36} alt="" />}
              name={f.display_name}
            />
          </li>
        ))}
      </ul>
    </nav>
  );
}
