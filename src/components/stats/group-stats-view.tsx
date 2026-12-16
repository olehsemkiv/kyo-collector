import Link from "next/link";
import { ChartPie, SquarePlus } from "lucide-react";
import { ArrowLink } from "@/components/ui/arrow-link";
import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { InlineAlert } from "@/components/ui/inline-alert";
import { pageTitleClasses } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { collectionGroupHref } from "@/lib/collection/params";
import { getGroupWithChildren } from "@/lib/catalog/queries";
import { listAlbumStats, listMemberStats } from "@/lib/stats/queries";
import {
  CARD_FORMS,
  COPY_FORMS,
  MEMBER_FORMS,
  albumItems,
  bucketSlices,
  memberItems,
  plural,
  toSlices,
  totals,
} from "@/lib/stats/slices";
import { assignSliceColors } from "@/lib/stats/cover-colors";
import { albumColorMap, albumCoverMap, memberPhotoMap, withImages } from "@/lib/stats/thumbs";
import { StatsBreakdown } from "./stats-breakdown";

export async function GroupStatsView({
  ownerId,
  owner,
  collectionBasePath,
  group,
  hideTitle = false,
}: {
  ownerId: string;
  /** null = поточний користувач. */
  owner: { username: string; display_name: string } | null;
  collectionBasePath: string;
  group: { id: string; name: string; kind?: "group" | "solo" };
  /** `<h1>` вже є в шапці сторінки гурту. */
  hideTitle?: boolean;
}) {
  const isSolo = group.kind === "solo";
  const isOwner = owner === null;
  const [albums, members, catalog] = await Promise.all([
    listAlbumStats(ownerId, group.id),
    listMemberStats(ownerId, group.id),
    getGroupWithChildren(group.id),
  ]);

  const title = hideTitle ? null : <h1 className={pageTitleClasses}>{group.name}</h1>;

  if (albums.error || members.error) {
    return (
      <div className="space-y-4">
        {title}
        <InlineAlert tone="danger">
          Не вдалося завантажити статистику. Спробуйте оновити сторінку.
        </InlineAlert>
      </div>
    );
  }

  const total = totals(albums.rows);
  if (total.cards === 0) {
    const what = isSolo ? "цього виконавця" : "цієї групи";
    return (
      <div className="space-y-4">
        {title}
        {isOwner ? (
          <EmptyState
            icon={ChartPie}
            title={`У вас ще немає карток ${what}`}
            action={
              <Link href="/add" className={buttonClasses()}>
                <SquarePlus size={16} strokeWidth={1.75} aria-hidden="true" />
                Додати картку
              </Link>
            }
          />
        ) : (
          <EmptyState
            icon={ChartPie}
            title={`У ${owner?.display_name ?? "цього користувача"} немає карток ${what}`}
          />
        )}
      </div>
    );
  }

  const albumAll = withImages(
    albumItems(albums.rows, group.id),
    albumCoverMap(catalog?.albums ?? []),
  );
  const memberAll = withImages(memberItems(members.rows), memberPhotoMap(catalog?.members ?? []));
  // Колір шматка альбому — з його обкладинки (скоригований під контраст); без неї — палітра.
  const albumBuckets = bucketSlices(albumAll);
  const albumSlices = toSlices(
    albumBuckets,
    undefined,
    undefined,
    assignSliceColors(albumBuckets, albumColorMap(catalog?.albums ?? [])),
  );
  // Юніт-картка рахується кожній своїй учасниці: сума по учасницях може перевищувати реальну кількість
  // карток гурту. Центр діаграми й відсотки беруться від реальної кількості (total.cards).
  const memberSlicesRaw = toSlices(
    bucketSlices(memberAll, {
      otherLabel: (k) => `Інші (${k} ${plural(k, MEMBER_FORMS)})`,
    }),
    undefined,
    total.cards,
  );
  // «Інші (k)» сумує появи учасниць (юніт — по разу кожній): число не може перевищувати реальні картки.
  const memberSlices = memberSlicesRaw.map((s) =>
    s.kind === "other" ? { ...s, cards: Math.min(s.cards, total.cards), copies: Math.min(s.copies, total.copies) } : s,
  );
  const hasUnits = totals(memberAll).cards > total.cards;
  const cardsText = `${total.cards} ${plural(total.cards, CARD_FORMS)}`;
  const copiesText =
    total.copies !== total.cards ? ` (${total.copies} ${plural(total.copies, COPY_FORMS)})` : "";

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        {title}
        <p className="text-sm text-fg">
          {isOwner
            ? `У вас ${cardsText} ${isSolo ? "цього виконавця" : "цієї групи"}${copiesText}`
            : `У ${owner?.display_name ?? "користувача"} ${cardsText} ${isSolo ? "цього виконавця" : "цієї групи"}${copiesText}`}
        </p>
        <ArrowLink
          href={collectionGroupHref(collectionBasePath, group.id)}
          className="text-sm"
        >
          {owner ? `Переглянути в колекції ${owner.display_name}` : "Переглянути в колекції"}
        </ArrowLink>
      </div>
      <div className={`grid gap-6 ${isSolo ? "max-w-3xl" : "md:grid-cols-2"}`}>
        <Panel as="div">
          <StatsBreakdown
            title="За альбомами"
            slices={albumSlices}
            items={albumAll}
            total={totals(albumAll)}
            showGroupColumn={false}
            unitLabel="альбомами"
          />
        </Panel>
        {!isSolo && (
          <Panel as="div">
            <StatsBreakdown
              title="За учасницями"
              slices={memberSlices}
              items={memberAll}
              total={total}
              percentBase={total.cards}
              showGroupColumn={false}
              unitLabel="учасницями"
            />
            {hasUnits && (
              <p className="mt-3 text-xs text-muted">
                Юніт-картки враховано кожній учасниці, тож відсотки в сумі можуть бути понад 100%.
              </p>
            )}
          </Panel>
        )}
      </div>
    </div>
  );
}
