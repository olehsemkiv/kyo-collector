import { Users } from "lucide-react";
import { getCurrentUserIdSafe } from "@/lib/auth/dal";
import { sortFriends, type FriendRow } from "@/lib/friends/list";
import { listFriends } from "@/lib/friends/queries";
import { MenuDisclosure } from "@/components/ui/menu-disclosure";
import { Skeleton } from "@/components/ui/skeleton";
import { sidebarItemClasses } from "@/app/(app)/nav-items";
import { FriendsList } from "./friends-list";
import { FriendsMenuTrigger } from "./friends-menu-trigger";

const TITLE_ID_PREFIX = "friends-menu-title";

export function FriendsMenuSkeleton({ placement }: { placement: "sidebar" | "header" }) {
  if (placement === "header") return <Skeleton className="h-9 w-24 rounded-full" />;
  return (
    <div aria-hidden="true" className="flex flex-col items-center gap-1 px-1 py-1.5">
      <Skeleton className="h-8 w-11 rounded-full" />
      <Skeleton className="h-3 w-9" />
    </div>
  );
}

/** Вміст поповера: заголовок і список друзів / порожній стан / помилка. */
export function FriendsMenuPanel({
  friends,
  error,
  titleId,
}: {
  friends: FriendRow[];
  error: boolean;
  titleId: string;
}) {
  return (
    <>
      <p id={titleId} className="px-2 pb-1.5 pt-1 text-sm font-semibold text-fg">
        Друзі
      </p>
      {error ? (
        <p className="px-2 py-1 text-sm text-muted">Не вдалося завантажити список друзів</p>
      ) : friends.length === 0 ? (
        <div className="flex flex-col items-center gap-1 px-2 py-4 text-center">
          <Users size={20} strokeWidth={1.75} aria-hidden="true" className="text-subtle" />
          <p className="text-sm text-fg">Поки що тут нікого</p>
          <p className="text-xs text-muted">Друзі з’являться після першого входу на сайт</p>
        </div>
      ) : (
        <nav aria-labelledby={titleId}>
          <FriendsList friends={friends} />
        </nav>
      )}
    </>
  );
}

/** Пункт «Друзі» з поповером (сайдбар або мобільна шапка). Не кидає. */
export async function FriendsMenu({ placement }: { placement: "sidebar" | "header" }) {
  const [meId, res] = await Promise.all([getCurrentUserIdSafe(), listFriends()]);
  const error = res.error || meId === null;
  const friends = sortFriends(
    res.items.filter((f) => f.id !== meId),
    meId ?? "",
  );
  const titleId = `${TITLE_ID_PREFIX}-${placement}`;
  const trigger = (
    <FriendsMenuTrigger
      placement={placement}
      friendUsernames={error ? [] : friends.map((f) => f.username)}
      count={error ? null : friends.length}
    />
  );
  const panel = <FriendsMenuPanel friends={friends} error={error} titleId={titleId} />;

  if (placement === "sidebar") {
    return (
      <MenuDisclosure
        className="w-full"
        summaryClassName={sidebarItemClasses}
        panelClassName="top-0 left-full ml-3 max-h-[min(28rem,calc(100dvh-2rem))] w-72 overflow-y-auto"
        summary={trigger}
      >
        {panel}
      </MenuDisclosure>
    );
  }
  return (
    <MenuDisclosure
      summaryClassName="group rounded-full"
      panelClassName="right-0 top-full mt-2 max-h-[70vh] w-72 max-w-[calc(100vw-2rem)] overflow-y-auto"
      summary={trigger}
    >
      {panel}
    </MenuDisclosure>
  );
}
