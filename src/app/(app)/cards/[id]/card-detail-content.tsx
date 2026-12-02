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
import { buildCollectionHref, parseCollectionParams } from "@/lib/collection/params";
import { Avatar } from "@/components/avatar";
import { getCard } from "@/lib/cards/queries";
import { CardImage } from "@/components/card-image";
import { CardOwnerPanel } from "./card-owner-panel";

export async function CardDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const user = await requireUser();
  const card = await getCard(id);
  if (!card) notFound();

  const isOwner = card.owner_id === user.id;
  const catalogs = isOwner
    ? await Promise.all([listGroups(), listAllMembers(), listAllAlbums(), listTags()])
    : null;

  const dateLabel = new Intl.DateTimeFormat("uk-UA", { dateStyle: "long" }).format(
    new Date(card.created_at),
  );

  // Соло (за kind): єдина учасниця тезка виконавця, тож рядок «Учасниця» зайвий.
  const isSoloMember = card.group.kind === "solo";

  const view = (
    <div className="space-y-4">
      <h1 className="break-words text-2xl font-semibold text-zinc-900">{card.caption}</h1>
      <dl className="grid grid-cols-[8rem_1fr] gap-x-4 gap-y-2 text-sm">
        <dt className="text-zinc-500">Гурт / виконавець</dt>
        <dd className="text-zinc-900">
          {isOwner ? (
            <Link href={`/cards?group=${card.group.id}`} className="underline">
              {card.group.name}
            </Link>
          ) : (
            <Link
              href={buildCollectionHref(friendCollectionHref(card.owner.username), {
                ...parseCollectionParams({}),
                groupId: card.group.id,
              })}
              className="underline"
            >
              {card.group.name}
            </Link>
          )}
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
        <dt className="text-zinc-500">Кількість</dt>
        <dd className="text-zinc-900">{card.quantity}</dd>
        {card.note && (
          <>
            <dt className="text-zinc-500">Нотатка</dt>
            <dd className="whitespace-pre-wrap break-words text-zinc-900">{card.note}</dd>
          </>
        )}
        <dt className="text-zinc-500">Додано</dt>
        <dd className="text-zinc-900">{dateLabel}</dd>
        {!isOwner && (
          <>
            <dt className="text-zinc-500">Власник</dt>
            <dd className="text-zinc-900">
              <Link
                href={profileHref(card.owner.username)}
                className="inline-flex items-center gap-2 underline"
              >
                <Avatar url={card.owner.avatar_url} name={card.owner.display_name} size={24} alt="" />
                {card.owner.display_name}
              </Link>
            </dd>
          </>
        )}
      </dl>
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

  const back = isOwner ? (
    <Link href="/cards" className="text-sm text-zinc-600 underline">
      ← До моїх карток
    </Link>
  ) : (
    <Link href={friendCollectionHref(card.owner.username)} className="text-sm text-zinc-600 underline">
      ← До колекції {card.owner.display_name}
    </Link>
  );

  if (catalogs) {
    return (
      <div className="space-y-4">
        {back}
        <CardOwnerPanel
          card={card}
          userId={user.id}
          groups={catalogs[0]}
          members={catalogs[1]}
          albums={catalogs[2]}
          tags={catalogs[3]}
          image={image}
        >
          {view}
        </CardOwnerPanel>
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
