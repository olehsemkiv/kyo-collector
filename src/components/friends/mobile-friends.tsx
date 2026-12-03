import { Users } from "lucide-react";
import { getCurrentUserIdSafe } from "@/lib/auth/dal";
import { sortFriends } from "@/lib/friends/list";
import { listFriends } from "@/lib/friends/queries";
import { MenuDisclosure } from "@/components/ui/menu-disclosure";
import { Skeleton } from "@/components/ui/skeleton";
import { FriendsList } from "./friends-list";

export function MobileFriendsSkeleton() {
  return <Skeleton className="h-9 w-24 rounded-full" />;
}

/** Кнопка «Друзі» в мобільній шапці з випадним списком. Не кидає. */
export async function MobileFriends() {
  const [meId, res] = await Promise.all([getCurrentUserIdSafe(), listFriends()]);
  const error = res.error || meId === null;
  const friends = sortFriends(res.items, meId ?? "").filter((f) => !f.isMe);
  const others = error ? null : friends.length;
  return (
    <MenuDisclosure
      label="Друзі"
      summaryClassName="h-9 gap-2 rounded-full px-3 text-sm font-medium text-muted hover:bg-surface-2 hover:text-fg"
      panelClassName="right-0 top-full mt-2 max-h-[70vh] w-72 max-w-[calc(100vw-2rem)] overflow-y-auto"
      summary={
        <>
          <Users size={16} strokeWidth={1.75} aria-hidden="true" />
          <span aria-hidden="true">Друзі{others ? ` (${others})` : ""}</span>
        </>
      }
    >
      <nav aria-label="Список друзів">
        <FriendsList friends={friends} error={error} />
      </nav>
    </MenuDisclosure>
  );
}
