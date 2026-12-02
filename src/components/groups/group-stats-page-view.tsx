import { notFound } from "next/navigation";
import { getGroupBasic } from "@/lib/catalog/queries";
import { collectionHrefFor } from "@/lib/friends/links";
import { listFriends, listGroupOwnerTotals } from "@/lib/friends/queries";
import { buildPeopleSwitcher, groupTabHref } from "@/lib/groups/switcher";
import type { GroupsOwner } from "@/lib/groups/owner";
import { GroupStatsView } from "@/components/stats/group-stats-view";
import { GroupHeader } from "./group-header";

export async function GroupStatsPageView({ groupId, ctx }: { groupId: string; ctx: GroupsOwner }) {
  const { owner, isOwner, basePath, userId } = ctx;
  const [group, friends, ownerTotals] = await Promise.all([
    getGroupBasic(groupId),
    listFriends(),
    listGroupOwnerTotals(groupId),
  ]);
  if (!group) notFound();
  // Перемикач — другорядний: при помилці приховуємо, статистика лишається робочою.
  const switcher =
    friends.error || ownerTotals.error
      ? []
      : buildPeopleSwitcher({
          friends: friends.items,
          meId: userId,
          activeId: owner.id,
          count: (id) => ownerTotals.totals.get(id)?.cards ?? 0,
          href: groupTabHref("stats", group.id),
        });

  return (
    <div className="space-y-6">
      <GroupHeader
        group={group}
        owner={owner}
        isOwner={isOwner}
        basePath={basePath}
        tab="stats"
        switcher={switcher}
      />
      <GroupStatsView
        hideTitle
        ownerId={owner.id}
        owner={isOwner ? null : { username: owner.username, display_name: owner.display_name }}
        collectionBasePath={collectionHrefFor(isOwner, owner.username)}
        group={{ id: group.id, name: group.name, kind: group.kind }}
      />
    </div>
  );
}
