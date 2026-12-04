import Link from "next/link";
import {
  ChartPie,
  Clock,
  Copy,
  GalleryVerticalEnd,
  SquarePlus,
  UsersRound,
} from "lucide-react";
import { ArrowLink } from "@/components/ui/arrow-link";
import { Avatar } from "@/components/avatar";
import { CollectionGrid } from "@/components/collection/collection-grid";
import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { InlineAlert } from "@/components/ui/inline-alert";
import { pageTitleClasses } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { StatTile } from "@/components/ui/stat-tile";
import { friendCollectionHref, groupHref, groupsBaseHref } from "@/lib/friends/links";
import { templatesBaseHref } from "@/lib/templates/links";
import type { RawSearchParams } from "@/lib/collection/params";
import { listRecentCards, listShowcaseCards } from "@/lib/collection/queries";
import { parseStatsParams, sanitizeStatsGroup } from "@/lib/stats/params";
import { listAllAlbums, listAllMembers, listGroups } from "@/lib/catalog/queries";
import { listAlbumStats } from "@/lib/stats/queries";
import {
  albumItems,
  bucketSlices,
  CARD_FORMS,
  COPY_FORMS,
  GROUP_FORMS,
  groupItems,
  groupTotals,
  plural,
  toSlices,
  totals,
} from "@/lib/stats/slices";
import { albumCoverMap, groupImageMap, withImages } from "@/lib/stats/thumbs";
import type { Profile } from "@/lib/types/profile";
import { ShowcaseSection } from "./showcase-section";
import { GroupSwitcher } from "./group-switcher";
import { StatsBreakdown } from "./stats-breakdown";

export async function ProfileView({
  owner,
  isOwner,
  basePath,
  rawParams,
}: {
  owner: Profile;
  isOwner: boolean;
  basePath: string;
  rawParams: RawSearchParams;
}) {
  const [stats, showcase, recent] = await Promise.all([
    listAlbumStats(owner.id),
    listShowcaseCards(owner.id),
    listRecentCards(owner.id, 12),
  ]);
  const fromUsername = isOwner ? undefined : owner.username;

  const all = totals(stats.rows);
  const groups = groupTotals(stats.rows);
  const showTiles = !stats.error && stats.rows.length > 0;

  const header = (
    <Panel
      as="div"
      className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between"
    >
      <div className="flex min-w-0 items-center gap-4">
        <Avatar url={owner.avatar_url} name={owner.display_name} size={88} />
        <div className="min-w-0 space-y-1">
          <h1 className={pageTitleClasses}>{owner.display_name}</h1>
          <p className="text-sm text-muted">@{owner.username}</p>
        </div>
      </div>
      {showTiles && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <StatTile
            icon={GalleryVerticalEnd}
            value={all.cards}
            label={plural(all.cards, CARD_FORMS)}
          />
          {all.copies !== all.cards && (
            <StatTile icon={Copy} value={all.copies} label={plural(all.copies, COPY_FORMS)} />
          )}
          <StatTile
            icon={UsersRound}
            value={groups.length}
            label={plural(groups.length, GROUP_FORMS)}
          />
        </div>
      )}
    </Panel>
  );

  if (stats.error) {
    return (
      <div className="space-y-8">
        {header}
        <InlineAlert tone="danger">
          Не вдалося завантажити статистику. Спробуйте оновити сторінку.
        </InlineAlert>
      </div>
    );
  }

  if (all.cards === 0) {
    return (
      <div className="space-y-8">
        {header}
        {isOwner ? (
          <EmptyState
            icon={GalleryVerticalEnd}
            title="Карток ще немає"
            action={
              <Link href="/add" className={buttonClasses()}>
                <SquarePlus size={16} strokeWidth={1.75} aria-hidden="true" />
                Додати першу картку
              </Link>
            }
          />
        ) : (
          <EmptyState icon={GalleryVerticalEnd} title={`У ${owner.display_name} ще немає карток`} />
        )}
      </div>
    );
  }

  const groupsBase = groupsBaseHref(isOwner ? null : owner.username);
  const groupId = sanitizeStatsGroup(
    parseStatsParams(rawParams).groupId,
    new Set(groups.map((g) => g.id)),
  );
  const groupName = groups.find((g) => g.id === groupId)?.name;
  // «Усі групи» — розподіл за групами; вибрана група — за її альбомами.
  // Каталог потрібен лише для мініатюр: обкладинки альбомів — на вкладці гурту;
  // зображення груп (фото соло-учасниці / обкладинка альбому) — на «Усі групи».
  const imagePaths = groupId
    ? albumCoverMap(await listAllAlbums())
    : await (async () => {
        const [catalogGroups, catalogMembers, catalogAlbums] = await Promise.all([
          listGroups(),
          listAllMembers(),
          listAllAlbums(),
        ]);
        return groupImageMap(catalogGroups, catalogMembers, catalogAlbums, stats.rows);
      })();
  const items = withImages(groupId ? albumItems(stats.rows, groupId) : groupItems(groups), imagePaths);
  const slices = toSlices(
    bucketSlices(
      items,
      groupId ? {} : { otherLabel: (k) => `Інші (${k} ${plural(k, GROUP_FORMS)})` },
    ),
  );

  return (
    <div className="space-y-8">
      {header}

      <Panel
        icon={ChartPie}
        title={groupId ? "Колекція за альбомами" : "Колекція за групами"}
      >
        <div className="space-y-5">
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {groupId && <ArrowLink href={groupHref(groupsBase, groupId)}>Сторінка групи</ArrowLink>}
            <ArrowLink href={groupsBase}>Усі гурти</ArrowLink>
            <ArrowLink href={templatesBaseHref(isOwner ? null : owner.username)}>
              Темплейти
            </ArrowLink>
          </div>
          <GroupSwitcher
            basePath={basePath}
            groups={groups}
            activeGroupId={groupId}
            totalCards={all.cards}
          />
          <StatsBreakdown
            title={groupName ?? "Усі групи"}
            headingLevel={3}
            slices={slices}
            items={items}
            total={totals(items)}
            showGroupColumn={false}
            unitLabel={groupId ? "альбомами" : "групами"}
          />
        </div>
      </Panel>

      <ShowcaseSection
        items={showcase.items}
        error={showcase.error}
        isOwner={isOwner}
        fromUsername={fromUsername}
      />

      <Panel
        icon={Clock}
        title="Останні додані"
        action={{
          href: isOwner ? "/cards" : friendCollectionHref(owner.username),
          label: "Уся колекція",
        }}
      >
        {recent.error ? (
          <InlineAlert tone="danger">
            Не вдалося завантажити останні картки. Спробуйте оновити сторінку.
          </InlineAlert>
        ) : (
          <CollectionGrid
            items={recent.items}
            fromUsername={fromUsername}
            feature={isOwner ? "toggle" : "badge"}
          />
        )}
      </Panel>
    </div>
  );
}
