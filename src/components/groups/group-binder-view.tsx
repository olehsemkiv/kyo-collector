import Link from "next/link";
import { notFound } from "next/navigation";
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
        <p className="text-sm text-red-700" role="alert">
          Не вдалося завантажити картки. Спробуйте оновити сторінку.
        </p>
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
        <div className="space-y-2 text-sm text-zinc-600">
          <p>
            {isOwner ? "У вас ще немає карток" : `У ${owner.display_name} немає карток`}{" "}
            {isSolo ? "цього виконавця" : "цього гурту"}
          </p>
          <p className="flex flex-wrap gap-4">
            <Link href={`/catalog?group=${group.id}`} className="underline">
              Переглянути в каталозі →
            </Link>
            {isOwner ? (
              <>
                <Link href="/add" className="underline">
                  Додати картку
                </Link>
                <Link href={wishlistHref} className="underline">
                  Wishlist цього {isSolo ? "виконавця" : "гурту"} →
                </Link>
              </>
            ) : (
              <Link href={groupsBaseHref(owner.username)} className="underline">
                ← Усі гурти {owner.display_name}
              </Link>
            )}
          </p>
        </div>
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
      <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
        <Link href={collectionHref} className="text-zinc-600 underline">
          {isOwner ? "Переглянути в колекції →" : `Переглянути в колекції ${owner.display_name} →`}
        </Link>
        <Link href={wishlistHref} className="text-zinc-600 underline">
          Wishlist цього {isSolo ? "виконавця" : "гурту"} →
        </Link>
      </div>
      {cardsRes.truncated && (
        <p className="text-sm text-amber-800" role="status">
          Показано перші {GROUP_CARDS_LIMIT} карток. Повний список —{" "}
          <Link href={collectionHref} className="underline">
            у Колекції →
          </Link>
        </p>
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
        <div className="min-w-0 space-y-10">
          {albumId !== null && (
            <Link
              href={groupHref(basePath, group.id, { memberId })}
              className="inline-block text-sm text-zinc-600 underline"
            >
              ← Усі альбоми
            </Link>
          )}
          {sections.length === 0 ? (
            <div className="space-y-2 text-sm text-zinc-600">
              <p>
                У цьому альбомі немає карток{memberName ? ` ${memberName}` : ""}
              </p>
              <Link href={groupHref(basePath, group.id, { albumId })} className="underline">
                Показати всіх учасниць
              </Link>
            </div>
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
