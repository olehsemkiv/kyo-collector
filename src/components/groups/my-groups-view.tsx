import Link from "next/link";
import { BookOpen, SquarePlus, UsersRound } from "lucide-react";
import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { InlineAlert } from "@/components/ui/inline-alert";
import { CARD_FORMS, plural } from "@/lib/stats/slices";
import { PageHeader } from "@/components/ui/page-header";
import { listAllAlbums, listAllMembers, listGroups } from "@/lib/catalog/queries";
import { listCollectionFacetGroups } from "@/lib/collection/queries";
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
    listCollectionFacetGroups(owner.id, "owned"),
    listAlbumStats(owner.id),
    listGroups(),
    listAllMembers(),
    listAllAlbums(),
    listFriends(),
  ]);

  const title = isOwner ? (
    <PageHeader icon={UsersRound} title="Мої гурти" />
  ) : (
    <PageHeader
      icon={UsersRound}
      leading={<Avatar url={owner.avatar_url} name={owner.display_name} size={48} alt="" />}
      title={`Гурти ${owner.display_name}`}
    />
  );

  if (facets.error || stats.error) {
    return (
      <div className="space-y-6">
        {title}
        <InlineAlert tone="danger">Не вдалося завантажити гурти. Спробуйте оновити сторінку.</InlineAlert>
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
        countAria: `${f.cards} ${plural(f.cards, CARD_FORMS)}`,
        href: groupsBaseHref(f.isMe ? null : f.username),
        active: f.id === owner.id,
        name: f.display_name,
        avatarUrl: f.avatar_url,
      }));

  return (
    <div>
      {switcher.length > 1 && (
        <div className="mb-4">
          <PeopleSwitcher options={switcher} label="Чиї гурти" />
        </div>
      )}
      {title}
      {tiles.length === 0 ? (
        <EmptyState
          icon={UsersRound}
          title={isOwner ? "У вас ще немає карток" : `У ${owner.display_name} ще немає карток`}
          action={
            isOwner ? (
              <div className="flex flex-wrap justify-center gap-2">
                <Link href="/add" className={buttonClasses()}>
                  <SquarePlus size={16} strokeWidth={1.75} aria-hidden="true" />
                  Додати першу картку
                </Link>
                <Link href="/catalog" className={buttonClasses({ variant: "secondary" })}>
                  <BookOpen size={16} strokeWidth={1.75} aria-hidden="true" />
                  Переглянути каталог
                </Link>
              </div>
            ) : undefined
          }
        />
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
