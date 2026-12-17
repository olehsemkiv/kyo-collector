import Link from "next/link";
import { notFound } from "next/navigation";
import { GalleryVerticalEnd, SquarePlus } from "lucide-react";
import { ArrowLink } from "@/components/ui/arrow-link";
import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { InlineAlert } from "@/components/ui/inline-alert";
import { NO_ALBUM_LABEL } from "@/lib/catalog/display";
import { isFilterPrimaryTag } from "@/lib/catalog/tag-split";
import { getGroupBasic, getGroupWithChildren, listTags } from "@/lib/catalog/queries";
import { collectionGroupHref, type RawSearchParams } from "@/lib/collection/params";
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
import { buildTagChips, filterByTags } from "@/lib/groups/tag-filter";
import type { GroupsOwner } from "@/lib/groups/owner";
import { buildPeopleSwitcher, groupTabHref } from "@/lib/groups/switcher";
import { AlbumPanel } from "./album-panel";
import { AlbumSection } from "./album-section";
import { GroupHeader } from "./group-header";
import { MemberChips } from "./member-chips";
import { TagChips } from "./tag-chips";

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
  const [group, tree, friends, ownerTotals, cardsRes, tags] = await Promise.all([
    getGroupBasic(groupId),
    getGroupWithChildren(groupId),
    listFriends(),
    listGroupOwnerTotals(groupId),
    listGroupCollectionCards(owner.id, groupId),
    listTags(),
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
  const wishlistHref = collectionGroupHref(collectionBase, group.id, { status: "wishlist" });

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
              <Link href={collectionGroupHref("/catalog", group.id)} className={buttonClasses({ variant: "secondary" })}>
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
  const { memberId, albumId, tagIds } = sanitizeGroupPageParams(parsed, {
    memberIds: new Set(all.flatMap((c) => c.members.map((m) => m.id))),
    albumIds: new Set(all.flatMap((c) => (c.album_id ? [c.album_id] : []))),
    tagIds: new Set(
      all.flatMap((c) => c.tag_ids).filter((t) => tags.some((x) => x.id === t)),
    ),
    hasNoAlbum: all.some((c) => !c.album_id),
    isSolo,
  });

  const byMember = filterByMember(all, memberId);
  const filtered = filterByTags(byMember, tagIds);
  const panel = buildAlbumPanel(all, filtered, albumMeta);
  const sections = buildAlbumSections(filtered, albumMeta).filter(
    (s) => albumId === null || s.key === albumId,
  );
  const chips = isSolo ? [] : buildMemberChips(all, tree?.members ?? []);
  const totalCounts = countStatuses(all);
  // Лічильники тегів: за учасницею й альбомом, без урахування самих тегів («будь-який»).
  const countCards =
    albumId === null
      ? byMember
      : byMember.filter((c) => (albumId === "none" ? !c.album_id : c.album_id === albumId));
  const tagChips = buildTagChips(all, countCards, tags);
  const memberName = chips.find((c) => c.id === memberId)?.name;

  const collectionHref = collectionGroupHref(collectionBase, group.id, {
    memberId,
    albumId,
    tagIds,
  });

  const forWho = memberName ? ` для ${memberName}` : "";
  const emptyTitle =
    tagIds.length > 0
      ? albumId === "none"
        ? `У розділі «${NO_ALBUM_LABEL}» немає карток з вибраними тегами${forWho}`
        : albumId
          ? `У цьому альбомі немає карток з вибраними тегами${forWho}`
          : `Немає карток з вибраними тегами${forWho}`
      : albumId === "none"
        ? `У розділі «${NO_ALBUM_LABEL}» немає карток${forWho}`
        : `У цьому альбомі немає карток${forWho}`;
  const emptyActions = [
    tagIds.length > 0 && { href: groupHref(basePath, group.id, { memberId, albumId }), label: "Скинути теги" },
    memberId && { href: groupHref(basePath, group.id, { albumId, tagIds }), label: "Показати всіх учасниць" },
  ].filter((a): a is { href: string; label: string } => !!a);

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
      {(chips.length > 0 || tagChips.length > 0) && (
        <div className="space-y-3">
          <MemberChips
            chips={chips}
            basePath={basePath}
            groupId={group.id}
            memberId={memberId}
            albumId={albumId}
            tagIds={tagIds}
          />
          <TagChips
            chips={tagChips}
            systemIds={new Set(tags.filter(isFilterPrimaryTag).map((t) => t.id))}
            basePath={basePath}
            groupId={group.id}
            memberId={memberId}
            albumId={albumId}
            tagIds={tagIds}
          />
        </div>
      )}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_16rem]">
        <AlbumPanel
          items={panel}
          basePath={basePath}
          groupId={group.id}
          memberId={memberId}
          selected={albumId}
          totalHave={countStatuses(filtered).have}
          tagIds={tagIds}
        />
        <div className="min-w-0 space-y-6">
          {albumId !== null && (
            <ArrowLink href={groupHref(basePath, group.id, { memberId, tagIds })} direction="back" className="text-sm">
              Усі альбоми
            </ArrowLink>
          )}
          {sections.length === 0 ? (
            <EmptyState
              icon={GalleryVerticalEnd}
              title={emptyTitle}
              action={
                emptyActions.length > 0 ? (
                  <div className="flex flex-wrap justify-center gap-2">
                    {emptyActions.map((a) => (
                      <Link key={a.label} href={a.href} className={buttonClasses({ variant: "secondary" })}>
                        {a.label}
                      </Link>
                    ))}
                  </div>
                ) : undefined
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
