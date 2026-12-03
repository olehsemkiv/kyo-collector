import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { CollectionGrid } from "@/components/collection/collection-grid";
import { friendCollectionHref, groupHref, groupsBaseHref } from "@/lib/friends/links";
import { templatesBaseHref } from "@/lib/templates/links";
import type { RawSearchParams } from "@/lib/collection/params";
import { listRecentCards, listShowcaseCards } from "@/lib/collection/queries";
import { parseStatsParams, sanitizeStatsGroup } from "@/lib/stats/params";
import { listAlbumStats } from "@/lib/stats/queries";
import {
  albumItems,
  bucketSlices,
  countsLabel,
  GROUP_FORMS,
  groupItems,
  groupTotals,
  plural,
  toSlices,
  totals,
} from "@/lib/stats/slices";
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

  const header = (
    <div className="flex flex-wrap items-center gap-4">
      <Avatar url={owner.avatar_url} name={owner.display_name} size={96} />
      <div className="min-w-0 space-y-1">
        <h1 className="break-words text-2xl font-semibold text-zinc-900">{owner.display_name}</h1>
        <p className="text-sm text-zinc-500">@{owner.username}</p>
        {!stats.error && stats.rows.length > 0 && (
          <p className="text-sm text-zinc-700">{countsLabel(totals(stats.rows))}</p>
        )}
        {isOwner && (
          <Link href="/settings" className="text-sm text-zinc-600 underline">
            Налаштування
          </Link>
        )}
      </div>
    </div>
  );

  if (stats.error) {
    return (
      <div className="space-y-8">
        {header}
        <p className="text-sm text-red-700" role="alert">
          Не вдалося завантажити статистику. Спробуйте оновити сторінку.
        </p>
      </div>
    );
  }

  const all = totals(stats.rows);
  if (all.cards === 0) {
    return (
      <div className="space-y-8">
        {header}
        <div className="space-y-2 text-sm text-zinc-600">
          {isOwner ? (
            <>
              <p>Карток ще немає</p>
              <Link href="/add" className="underline">
                Додати першу картку
              </Link>
            </>
          ) : (
            <p>У {owner.display_name} ще немає карток</p>
          )}
        </div>
      </div>
    );
  }

  const groupsBase = groupsBaseHref(isOwner ? null : owner.username);
  const groups = groupTotals(stats.rows);
  const groupId = sanitizeStatsGroup(
    parseStatsParams(rawParams).groupId,
    new Set(groups.map((g) => g.id)),
  );
  const groupName = groups.find((g) => g.id === groupId)?.name;
  // «Усі групи» — розподіл за групами; вибрана група — за її альбомами.
  const items = groupId ? albumItems(stats.rows, groupId) : groupItems(groups);
  const slices = toSlices(
    bucketSlices(
      items,
      groupId ? {} : { otherLabel: (k) => `Інші (${k} ${plural(k, GROUP_FORMS)})` },
    ),
  );

  return (
    <div className="space-y-10">
      {header}

      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="text-lg font-semibold text-zinc-900">
            {groupId ? "Колекція за альбомами" : "Колекція за групами"}
          </h2>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {groupId && (
              <Link href={groupHref(groupsBase, groupId)} className="text-zinc-600 underline">
                Сторінка групи →
              </Link>
            )}
            <Link href={groupsBase} className="text-zinc-600 underline">
              Усі гурти →
            </Link>
            <Link
              href={templatesBaseHref(isOwner ? null : owner.username)}
              className="text-zinc-600 underline"
            >
              Темплейти →
            </Link>
          </div>
        </div>
        <GroupSwitcher
          basePath={basePath}
          groups={groups}
          activeGroupId={groupId}
          totalCards={all.cards}
        />
        <StatsBreakdown
          title={groupName ?? "Усі групи"}
          slices={slices}
          items={items}
          total={totals(items)}
          showGroupColumn={false}
          unitLabel={groupId ? "альбомами" : "групами"}
        />
      </section>

      <ShowcaseSection
        items={showcase.items}
        error={showcase.error}
        isOwner={isOwner}
        fromUsername={fromUsername}
      />

      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="text-lg font-semibold text-zinc-900">Останні додані</h2>
          <Link
            href={isOwner ? "/cards" : friendCollectionHref(owner.username)}
            className="text-sm text-zinc-600 underline"
          >
            Уся колекція →
          </Link>
        </div>
        {recent.error ? (
          <p className="text-sm text-red-700" role="alert">
            Не вдалося завантажити останні картки. Спробуйте оновити сторінку.
          </p>
        ) : (
          <CollectionGrid
            items={recent.items}
            fromUsername={fromUsername}
            feature={isOwner ? "toggle" : "badge"}
          />
        )}
      </section>
    </div>
  );
}
