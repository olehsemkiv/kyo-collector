import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/dal";
import { isUuid } from "@/lib/catalog/validation";
import {
  listAllAlbums,
  listAllMembers,
  listGroups,
  listTags,
} from "@/lib/catalog/queries";
import { friendCollectionHref, profileHref } from "@/lib/friends/links";
import { parseUsernameSegment } from "@/lib/friends/params";
import {
  buildCollectionHref,
  parseCollectionParams,
  type RawSearchParams,
} from "@/lib/collection/params";
import { Avatar } from "@/components/avatar";
import { getCard } from "@/lib/cards/queries";
import { listCardHolders } from "@/lib/collection/item-queries";
import { CardImage } from "@/components/card-image";
import { CardAuthorPanel } from "./card-author-panel";
import { CardHolders } from "./card-holders";
import { MyItemPanel } from "./my-item-panel";

export async function CardDetailContent({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<RawSearchParams>;
}) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const user = await requireUser();
  const [card, { holders, myItem }, rawParams] = await Promise.all([
    getCard(id),
    listCardHolders(id, user.id),
    searchParams,
  ]);
  if (!card) notFound();

  const isAuthor = card.created_by === user.id;
  const catalogs = isAuthor
    ? await Promise.all([listGroups(), listAllMembers(), listAllAlbums(), listTags()])
    : null;

  // ?from=<username>: прийшли з колекції друга. Беремо профіль лише серед тих, кого вже знаємо
  // (власники записів і автор), тож невалідне/чуже значення просто ігнорується.
  const fromRaw = rawParams.from;
  const fromUsername = parseUsernameSegment(Array.isArray(fromRaw) ? (fromRaw[0] ?? "") : (fromRaw ?? ""));
  const knownProfiles = [card.author, ...holders.map((h) => h.user)];
  const from =
    fromUsername !== null
      ? (knownProfiles.find((p) => p.username === fromUsername && p.id !== user.id) ?? null)
      : null;
  const othersCount = holders.filter((h) => h.user_id !== user.id).length;

  const dateLabel = new Intl.DateTimeFormat("uk-UA", { dateStyle: "long" }).format(
    new Date(card.created_at),
  );

  // Соло (за kind): єдина учасниця тезка виконавця, тож рядок «Учасниця» зайвий.
  const isSoloMember = card.group.kind === "solo";

  const groupHref = from
    ? buildCollectionHref(friendCollectionHref(from.username), {
        ...parseCollectionParams({}),
        groupId: card.group.id,
      })
    : `/cards?group=${card.group.id}`;

  const view = (
    <div className="space-y-6">
      <div className="space-y-4">
        <h1 className="break-words text-2xl font-semibold text-zinc-900">{card.caption}</h1>
        <dl className="grid grid-cols-[8rem_1fr] gap-x-4 gap-y-2 text-sm">
          <dt className="text-zinc-500">Гурт / виконавець</dt>
          <dd className="text-zinc-900">
            <Link href={groupHref} className="underline">
              {card.group.name}
            </Link>
          </dd>
          {!isSoloMember && (
            <>
              <dt className="text-zinc-500">Учасниця</dt>
              <dd className="text-zinc-900">{card.member?.name ?? "— вся група —"}</dd>
            </>
          )}
          <dt className="text-zinc-500">Альбом</dt>
          <dd className="text-zinc-900">
            {card.album
              ? `${card.album.title}${card.album.year != null ? ` (${card.album.year})` : ""}`
              : "—"}
          </dd>
          <dt className="text-zinc-500">Теги</dt>
          <dd>
            {card.tags.length === 0 ? (
              <span className="text-zinc-900">—</span>
            ) : (
              <ul className="flex flex-wrap gap-1">
                {card.tags.map((t) => (
                  <li key={t.id} className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs text-zinc-700">
                    {t.name}
                  </li>
                ))}
              </ul>
            )}
          </dd>
          <dt className="text-zinc-500">В каталозі з</dt>
          <dd className="text-zinc-900">{dateLabel}</dd>
          {!isAuthor && (
            <>
              <dt className="text-zinc-500">Автор</dt>
              <dd className="text-zinc-900">
                <Link
                  href={profileHref(card.author.username)}
                  className="inline-flex items-center gap-2 underline"
                >
                  <Avatar url={card.author.avatar_url} name={card.author.display_name} size={24} alt="" />
                  {card.author.display_name}
                </Link>
              </dd>
            </>
          )}
        </dl>
      </div>
      <MyItemPanel cardId={card.id} item={myItem} />
      <CardHolders holders={holders} userId={user.id} />
    </div>
  );

  const image = (
    <CardImage
      path={card.image_path}
      alt={card.caption}
      fit="contain"
      priority
      sizes="(min-width:768px) 22rem, 100vw"
    />
  );

  const back = from ? (
    <Link href={friendCollectionHref(from.username)} className="text-sm text-zinc-600 underline">
      ← До колекції {from.display_name}
    </Link>
  ) : (
    <Link href="/cards" className="text-sm text-zinc-600 underline">
      ← До моїх карток
    </Link>
  );

  if (catalogs) {
    return (
      <div className="space-y-4">
        {back}
        <CardAuthorPanel
          card={card}
          userId={user.id}
          groups={catalogs[0]}
          members={catalogs[1]}
          albums={catalogs[2]}
          tags={catalogs[3]}
          image={image}
          othersCount={othersCount}
        >
          {view}
        </CardAuthorPanel>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      {back}
      <div className={LAYOUT}>{image}{view}</div>
    </div>
  );
}

const LAYOUT = "grid grid-cols-1 gap-8 md:grid-cols-[minmax(0,22rem)_1fr]";
