import Link from "next/link";
import { listAllAlbums, listAllMembers, listGroups } from "@/lib/catalog/queries";
import { listCollectionFacets } from "@/lib/collection/queries";
import { groupsBaseHref } from "@/lib/friends/links";
import { sortFriends } from "@/lib/friends/list";
import { listFriends } from "@/lib/friends/queries";
import { buildMyGroups } from "@/lib/groups/my-groups";
import type { GroupsOwner } from "@/lib/groups/owner";
import { listAlbumStats } from "@/lib/stats/queries";
import { CardGrid } from "@/components/ui/card-grid";
import { Avatar } from "@/components/avatar";
import { GroupTile } from "./group-tile";
import { PeopleSwitcher } from "./people-switcher";

export async function MyGroupsView({ ctx }: { ctx: GroupsOwner }) {
  const { owner, isOwner, basePath, userId } = ctx;
  const [facets, stats, groups, members, albums, friends] = await Promise.all([
    listCollectionFacets(owner.id, null, "owned"),
    listAlbumStats(owner.id),
    listGroups(),
    listAllMembers(),
    listAllAlbums(),
    listFriends(),
  ]);

  const title = isOwner ? (
    <h1 className="text-2xl font-semibold text-zinc-900">Мої гурти</h1>
  ) : (
    <div className="flex flex-wrap items-center gap-3">
      <Avatar url={owner.avatar_url} name={owner.display_name} size={40} alt="" />
      <h1 className="min-w-0 break-words text-2xl font-semibold text-zinc-900">
        Гурти {owner.display_name}
      </h1>
    </div>
  );

  if (facets.error || stats.error) {
    return (
      <div className="space-y-6">
        {title}
        <p className="text-sm text-danger-ink" role="alert">
          Не вдалося завантажити гурти. Спробуйте оновити сторінку.
        </p>
      </div>
    );
  }

  const tiles = buildMyGroups({
    facetGroups: facets.groups,
    albumStats: stats.rows,
    groups,
    members,
    albums,
  });

  // Лічильники людей — картки «в наявності» з profile_card_counts.
  const switcher = friends.error
    ? []
    : sortFriends(friends.items, userId).map((f) => ({
        id: f.id,
        label: f.isMe ? "Ви" : f.display_name,
        count: f.cards,
        href: groupsBaseHref(f.isMe ? null : f.username),
        active: f.id === owner.id,
      }));

  return (
    <div className="space-y-6">
      <PeopleSwitcher options={switcher} label="Чиї гурти" />
      {title}
      {tiles.length === 0 ? (
        <div className="space-y-2 text-sm text-muted">
          <p>{isOwner ? "У вас ще немає карток" : `У ${owner.display_name} ще немає карток`}</p>
          {isOwner && (
            <p className="flex flex-wrap gap-4">
              <Link href="/add" className="underline">
                Додати першу картку
              </Link>
              <Link href="/catalog" className="underline">
                Переглянути каталог
              </Link>
            </p>
          )}
        </div>
      ) : (
        <CardGrid aria-label="Гурти">
          {tiles.map((t) => (
            <li key={t.id} className="min-w-0">
              <GroupTile tile={t} basePath={basePath} />
            </li>
          ))}
        </CardGrid>
      )}
    </div>
  );
}
