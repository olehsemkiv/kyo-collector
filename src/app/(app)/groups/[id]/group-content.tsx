import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { requireUser } from "@/lib/auth/dal";
import { isUuid } from "@/lib/catalog/validation";
import { getGroupBasic } from "@/lib/catalog/queries";
import type { RawSearchParams } from "@/lib/collection/params";
import { collectionHrefFor, groupStatsHref, profileHref } from "@/lib/friends/links";
import { sortFriends } from "@/lib/friends/list";
import { parseUserParam } from "@/lib/friends/params";
import { listFriends, listGroupOwnerTotals } from "@/lib/friends/queries";
import { getProfileByUsername } from "@/lib/profile/queries";
import { Avatar } from "@/components/avatar";
import { CatalogImage } from "@/components/catalog-image";
import { GroupStatsView } from "@/components/stats/group-stats-view";

export async function GroupContent({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<RawSearchParams>;
}) {
  const { id } = await params;
  const userParam = parseUserParam(await searchParams);
  if (!isUuid(id) || userParam.kind === "invalid") notFound();
  const groupId = id.toLowerCase();

  // Усі запити нижче залежать від сесії (Supabase читає Date.now()), а йдуть паралельно,
  // тож динамічний доступ має бути ДО них, інакше Cache Components лається під час prerender.
  await connection();
  // Незалежні запити паралельно; 404 вирішуємо після.
  const [user, group, owner, friends, ownerTotals] = await Promise.all([
    requireUser(),
    getGroupBasic(groupId),
    userParam.kind === "user" ? getProfileByUsername(userParam.username) : Promise.resolve(null),
    listFriends(),
    listGroupOwnerTotals(groupId),
  ]);
  if (!group) notFound();
  if (userParam.kind === "user" && !owner) notFound();
  // Свій username у ?user= — звичайний власний вигляд.
  const friend = owner && owner.id !== user.id ? owner : null;

  // Перемикач — другорядний елемент: при помилці будь-якого з двох запитів його
  // просто приховуємо, а статистика групи лишається робочою.
  const switcher =
    friends.error || ownerTotals.error
      ? null
      : sortFriends(friends.items, user.id).map((f) => ({
          friend: f,
          cards: ownerTotals.totals.get(f.id)?.cards ?? 0,
        }));
  const activeId = friend ? friend.id : user.id;

  return (
    <div className="space-y-6">
      {switcher && switcher.length > 1 && (
        <nav aria-label="Чия статистика" className="flex flex-wrap gap-2">
          {switcher.map(({ friend: f, cards }) => {
            const active = f.id === activeId;
            return (
              <Link
                key={f.id}
                href={groupStatsHref(groupId, f.isMe ? null : f.username)}
                aria-current={active ? "page" : undefined}
                className={`rounded-full border px-3 py-1 text-sm ${
                  active
                    ? "border-zinc-900 bg-zinc-900 text-white"
                    : "border-zinc-300 text-zinc-700 hover:bg-zinc-100"
                }`}
              >
                {f.isMe ? "Ви" : f.display_name} · {cards}
              </Link>
            );
          })}
        </nav>
      )}
      {friend && (
        <Link
          href={profileHref(friend.username)}
          className="inline-flex items-center gap-2 text-sm text-zinc-700 underline"
        >
          <Avatar url={friend.avatar_url} name={friend.display_name} size={24} alt="" />
          Колекція {friend.display_name}
        </Link>
      )}
      {group.kind === "solo" && group.solo_photo_path && (
        <CatalogImage
          path={group.solo_photo_path}
          alt={group.name}
          sizes="64px"
          className="size-16"
        />
      )}
      <GroupStatsView
        ownerId={friend ? friend.id : user.id}
        owner={friend ? { username: friend.username, display_name: friend.display_name } : null}
        collectionBasePath={collectionHrefFor(!friend, friend?.username ?? "")}
        group={{ id: group.id, name: group.name, kind: group.kind }}
      />
      <Link href={`/add/catalog?group=${group.id}`} className="inline-block text-sm text-zinc-600 underline">
        Керувати гуртом у каталозі
      </Link>
    </div>
  );
}
