import Link from "next/link";
import { notFound } from "next/navigation";
import { GalleryVerticalEnd, SquarePlus } from "lucide-react";
import { ArrowLink } from "@/components/ui/arrow-link";
import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { InlineAlert } from "@/components/ui/inline-alert";
import { getGroupBasic, getGroupWithChildren } from "@/lib/catalog/queries";
import { buildCollectionHref, parseCollectionParams, type RawSearchParams } from "@/lib/collection/params";
import { GROUP_CARDS_LIMIT, listGroupCollectionCards } from "@/lib/collection/queries";
import { collectionHrefFor, groupHref, groupsBaseHref } from "@/lib/friends/links";
import { listFriends, listGroupOwnerTotals } from "@/lib/friends/queries";
import {
  buildAlbumPanel,
  buildAlbumSections,
  buildMemberChips,
  countStatuses,
  filterByMember,
  parseGroupPageParams,
  sanitizeGroupPageParams,
  type AlbumMeta,
} from "@/lib/groups/binder";
import type { GroupsOwner } from "@/lib/groups/owner";
import { buildPeopleSwitcher, groupTabHref } from "@/lib/groups/switcher";
import { AlbumPanel } from "./album-panel";
import { AlbumSection } from "./album-section";
import { GroupHeader } from "./group-header";
import { MemberChips } from "./member-chips";

export async function GroupBinderView({
  groupId,
  ctx,
  rawParams,
}: {
  groupId: string;
  ctx: GroupsOwner;
  rawParams: RawSearchParams;
}) {
  const { owner, isOwner, basePath, userId } = ctx;
  const [group, tree, friends, ownerTotals, cardsRes] = await Promise.all([
    getGroupBasic(groupId),
    getGroupWithChildren(groupId),
    listFriends(),
    listGroupOwnerTotals(groupId),
    listGroupCollectionCards(owner.id, groupId),
  ]);
  if (!group) notFound();

  const switcher =
    friends.error || ownerTotals.error
      ? []
      : buildPeopleSwitcher({
          friends: friends.items,
          meId: userId,
          activeId: owner.id,
          count: (id) => ownerTotals.totals.get(id)?.cards ?? 0,
          href: groupTabHref("cards", group.id),
        });
  const header = (counts?: { have: number; shipping: number }) => (
    <GroupHeader
      group={group}
      owner={owner}
      isOwner={isOwner}
      basePath={basePath}
      tab="cards"
      counts={counts}
      switcher={switcher}
    />
  );

  if (cardsRes.error) {
    return (
      <div className="space-y-6">
        {header()}
        <InlineAlert tone="danger">Не вдалося завантажити картки. Спробуйте оновити сторінку.</InlineAlert>
      </div>
    );
  }

  const isSolo = group.kind === "solo";
  const all = cardsRes.items;
  const collectionBase = collectionHrefFor(isOwner, owner.username);
  const wishlistHref = buildCollectionHref(collectionBase, {
    ...parseCollectionParams({}),
    groupId: group.id,
    status: "wishlist",
  });

  if (all.length === 0) {
    return (
      <div className="space-y-6">
        {header({ have: 0, shipping: 0 })}
        <EmptyState
          icon={GalleryVerticalEnd}
          title={`${isOwner ? "У вас ще немає карток" : `У ${owner.display_name} немає карток`} ${
            isSolo ? "цього виконавця" : "цього гурту"
          }`}
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Link href={`/catalog?group=${group.id}`} className={buttonClasses({ variant: "secondary" })}>
                Переглянути в каталозі
              </Link>
              {isOwner ? (
                <>
                  <Link href="/add" className={buttonClasses()}>
                    <SquarePlus size={16} strokeWidth={1.75} aria-hidden="true" />
                    Додати картку
                  </Link>
                  <Link href={wishlistHref} className={buttonClasses({ variant: "secondary" })}>
                    Wishlist цього {isSolo ? "виконавця" : "гурту"}
                  </Link>
                </>
              ) : (
                <Link href={groupsBaseHref(owner.username)} className={buttonClasses({ variant: "secondary" })}>
                  Усі гурти {owner.display_name}
                </Link>
              )}
            </div>
          }
        />
      </div>
    );
  }

  const albumMeta = new Map<string, AlbumMeta>(
    (tree?.albums ?? []).map((a) => [
      a.id,
      { id: a.id, title: a.title, year: a.year, release_date: a.release_date, cover_path: a.cover_path },
    ]),
  );
  const parsed = parseGroupPageParams(rawParams);
  const { memberId, albumId } = sanitizeGroupPageParams(parsed, {
    memberIds: new Set(all.flatMap((c) => (c.member ? [c.member.id] : []))),
    albumIds: new Set(all.flatMap((c) => (c.album_id ? [c.album_id] : []))),
    hasNoAlbum: all.some((c) => !c.album_id),
    isSolo,
  });

  const byMember = filterByMember(all, memberId);
  const panel = buildAlbumPanel(all, byMember, albumMeta);
  const sections = buildAlbumSections(byMember, albumMeta).filter(
    (s) => albumId === null || s.key === albumId,
  );
  const chips = isSolo ? [] : buildMemberChips(all, tree?.members ?? []);
  const totalCounts = countStatuses(all);
  const memberName = chips.find((c) => c.id === memberId)?.name;

  const collectionHref = buildCollectionHref(collectionBase, {
    ...parseCollectionParams({}),
    groupId: group.id,
    memberId,
    albumId: albumId && albumId !== "none" ? albumId : null,
  });

  return (
    <div className="space-y-6">
      {header(totalCounts)}
      <div className="flex flex-wrap gap-x-6 gap-y-1">
        <ArrowLink href={collectionHref} className="text-sm">
          {isOwner ? "Переглянути в колекції" : `Переглянути в колекції ${owner.display_name}`}
        </ArrowLink>
        <ArrowLink href={wishlistHref} className="text-sm">
          Wishlist цього {isSolo ? "виконавця" : "гурту"}
        </ArrowLink>
      </div>
      {cardsRes.truncated && (
        <InlineAlert tone="warning" role="status">
          Показано перші {GROUP_CARDS_LIMIT} карток. Повний список —{" "}
          <Link
            href={collectionHref}
            className="underline underline-offset-4 interactive hover:no-underline focus-visible:focus-ring"
          >
            у Колекції
          </Link>
        </InlineAlert>
      )}
      <MemberChips
        chips={chips}
        basePath={basePath}
        groupId={group.id}
        memberId={memberId}
        albumId={albumId}
      />
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_16rem]">
        <AlbumPanel
          items={panel}
          basePath={basePath}
          groupId={group.id}
          memberId={memberId}
          selected={albumId}
          totalHave={countStatuses(byMember).have}
        />
        <div className="min-w-0 space-y-6">
          {albumId !== null && (
            <ArrowLink href={groupHref(basePath, group.id, { memberId })} direction="back" className="text-sm">
              Усі альбоми
            </ArrowLink>
          )}
          {sections.length === 0 ? (
            <EmptyState
              icon={GalleryVerticalEnd}
              title={`У цьому альбомі немає карток${memberName ? ` ${memberName}` : ""}`}
              action={
                <Link
                  href={groupHref(basePath, group.id, { albumId })}
                  className={buttonClasses({ variant: "secondary" })}
                >
                  Показати всіх учасниць
                </Link>
              }
            />
          ) : (
            sections.map((s) => (
              <AlbumSection
                key={s.key}
                section={s}
                large={albumId !== null}
                fromUsername={isOwner ? undefined : owner.username}
                isOwner={isOwner}
              />
            ))
          )}
        </div>
      </div>
    </div>
  );
}
