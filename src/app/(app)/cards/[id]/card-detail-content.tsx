import Link from "next/link";
import { ChevronLeft } from "lucide-react";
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
import { pageTitleClasses } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { Panel } from "@/components/ui/panel";
import { CardAuthorPanel } from "./card-author-panel";
import { CardHolders } from "./card-holders";
import { MyItemPanel } from "./my-item-panel";

const LINK_CLASS =
  "rounded-control text-accent-ink underline decoration-transparent underline-offset-4 interactive hover:decoration-current focus-visible:focus-ring";
const BACK_CLASS =
  "inline-flex items-center gap-0.5 rounded-control text-[13px] text-muted interactive hover:text-fg focus-visible:focus-ring";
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
        <h1 className={pageTitleClasses}>{card.caption}</h1>
        <Panel as="div">
        <dl className="grid grid-cols-[8rem_1fr] gap-x-4 gap-y-2 text-sm">
          <dt className="text-muted">Гурт / виконавець</dt>
          <dd className="text-fg">
            <Link href={groupHref} className={LINK_CLASS}>
              {card.group.name}
            </Link>
          </dd>
          {!isSoloMember && (
            <>
              <dt className="text-muted">Учасниця</dt>
              <dd className="text-fg">{card.member?.name ?? "— вся група —"}</dd>
            </>
          )}
          <dt className="text-muted">Альбом</dt>
          <dd className="text-fg">
            {card.album
              ? `${card.album.title}${card.album.year != null ? ` (${card.album.year})` : ""}`
              : "—"}
          </dd>
          <dt className="text-muted">Теги</dt>
          <dd>
            {card.tags.length === 0 ? (
              <span className="text-fg">—</span>
            ) : (
              <ul className="flex flex-wrap gap-1">
                {card.tags.map((t) => (
                  <li key={t.id}>
                    <Badge>{t.name}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </dd>
          <dt className="text-muted">В каталозі з</dt>
          <dd className="text-fg">{dateLabel}</dd>
          {!isAuthor && (
            <>
              <dt className="text-muted">Автор</dt>
              <dd className="text-fg">
                <Link
                  href={profileHref(card.author.username)}
                  className={`inline-flex items-center gap-2 ${LINK_CLASS}`}
                >
                  <Avatar url={card.author.avatar_url} name={card.author.display_name} size={24} alt="" />
                  {card.author.display_name}
                </Link>
              </dd>
            </>
          )}
        </dl>
        </Panel>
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
    <Link href={friendCollectionHref(from.username)} className={BACK_CLASS}>
      <ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" />
      До колекції {from.display_name}
    </Link>
  ) : (
    <Link href="/cards" className={BACK_CLASS}>
      <ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" />
      До моїх карток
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
