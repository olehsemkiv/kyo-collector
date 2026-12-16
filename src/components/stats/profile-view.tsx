import Link from "next/link";
import { ChartPie, Clock, GalleryVerticalEnd, SquarePlus } from "lucide-react";
import { ArrowLink } from "@/components/ui/arrow-link";
import { CollectionGrid } from "@/components/collection/collection-grid";
import { ProfileBanner } from "@/components/profile/profile-banner";
import {
  countAlbums,
  ProfileSummaryStrip,
} from "@/components/profile/profile-summary-strip";
import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { InlineAlert } from "@/components/ui/inline-alert";
import { cn } from "@/components/ui/cn";
import { Panel } from "@/components/ui/panel";
import {
  collectionHrefFor,
  groupHref,
  groupsBaseHref,
} from "@/lib/friends/links";
import type { RawSearchParams } from "@/lib/collection/params";
import { listRecentCards, listShowcaseCards } from "@/lib/collection/queries";
import { parseStatsParams, sanitizeStatsGroup } from "@/lib/stats/params";
import {
  listAllAlbums,
  listAllMembers,
  listGroups,
} from "@/lib/catalog/queries";
import { getProfileFavorites } from "@/lib/profile/queries";
import { listAlbumStats } from "@/lib/stats/queries";
import {
  albumItems,
  bucketSlices,
  GROUP_FORMS,
  groupItems,
  groupTotals,
  plural,
  toSlices,
  totals,
} from "@/lib/stats/slices";
import { assignSliceColors } from "@/lib/stats/cover-colors";
import { albumColorMap, albumCoverMap, groupImageMap, withImages } from "@/lib/stats/thumbs";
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
  const [stats, showcase, recent, favorites] = await Promise.all([
    listAlbumStats(owner.id),
    listShowcaseCards(owner.id),
    listRecentCards(owner.id, 12),
    getProfileFavorites(owner.id),
  ]);
  const fromUsername = isOwner ? undefined : owner.username;

  const all = totals(stats.rows);
  const groups = groupTotals(stats.rows);
  const header = (
    <ProfileBanner owner={owner} isOwner={isOwner} favorites={favorites} />
  );

  if (stats.error) {
    return (
      <div className="space-y-6">
        {header}
        <InlineAlert tone="danger">
          Не вдалося завантажити статистику. Спробуйте оновити сторінку.
        </InlineAlert>
      </div>
    );
  }

  if (all.cards === 0) {
    return (
      <div className="space-y-6">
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
          <EmptyState
            icon={GalleryVerticalEnd}
            title={`У ${owner.display_name} ще немає карток`}
          />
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
  const groupAlbums = groupId ? await listAllAlbums() : [];
  const imagePaths = groupId
    ? albumCoverMap(groupAlbums)
    : await (async () => {
        const [catalogGroups, catalogMembers, catalogAlbums] =
          await Promise.all([listGroups(), listAllMembers(), listAllAlbums()]);
        return groupImageMap(
          catalogGroups,
          catalogMembers,
          catalogAlbums,
          stats.rows,
        );
      })();
  const items = withImages(
    groupId ? albumItems(stats.rows, groupId) : groupItems(groups),
    imagePaths,
  );
  const buckets = bucketSlices(
    items,
    groupId
      ? {}
      : { otherLabel: (k) => `Інші (${k} ${plural(k, GROUP_FORMS)})` },
  );
  // Діаграма альбомів вибраного гурту: кольори з обкладинок; «Усі групи» — палітра.
  const slices = toSlices(
    buckets,
    undefined,
    undefined,
    groupId ? assignSliceColors(buckets, albumColorMap(groupAlbums)) : undefined,
  );

  const collectionHref = collectionHrefFor(isOwner, owner.username);
  // Правої колонки немає лише в друга без вітрини: тоді діаграма на всю ширину.
  const hasShowcase = showcase.error || showcase.items.length > 0 || isOwner;

  return (
    <div className="space-y-6">
      {header}

      <ProfileSummaryStrip
        recent={recent.items}
        cards={all.cards}
        copies={all.copies}
        groups={groups.length}
        albums={countAlbums(stats.rows)}
        collectionHref={collectionHref}
        fromUsername={fromUsername}
      />

      <div
        className={cn(
          "grid gap-6",
          hasShowcase && "xl:grid-cols-[minmax(0,1fr)_22rem] xl:items-start",
        )}
      >
        <Panel
          icon={ChartPie}
          title={groupId ? "Колекція за альбомами" : "Колекція за групами"}
        >
          <div className="space-y-5">
            {groupId && (
              <div>
                <ArrowLink href={groupHref(groupsBase, groupId)}>
                  Сторінка групи
                </ArrowLink>
              </div>
            )}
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
      </div>

      <Panel
        icon={Clock}
        title="Останні додані"
        action={{
          href: collectionHref,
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
