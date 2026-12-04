import Link from "next/link";
import { Copy, Disc3, GalleryVerticalEnd, UsersRound } from "lucide-react";
import { CardImage } from "@/components/card-image";
import { StatTile } from "@/components/ui/stat-tile";
import { cardHref } from "@/lib/friends/links";
import {
  ALBUM_FORMS,
  CARD_FORMS,
  COPY_FORMS,
  GROUP_FORMS,
  plural,
} from "@/lib/stats/slices";
import type { CardListItem } from "@/lib/types/card";

export const STRIP_THUMBS = 6;

/** Кількість різних альбомів у рядках статистики (без «Без альбому»). */
export function countAlbums(rows: { album_id: string | null }[]): number {
  return new Set(rows.map((r) => r.album_id).filter((id): id is string => !!id)).size;
}

/**
 * Смужка під банером: ліворуч мініатюри 6 останніх доданих карток (+N -> уся колекція),
 * праворуч статистика (картки, копії лише коли відрізняються, гурти, альбоми).
 */
export function ProfileSummaryStrip({
  recent,
  cards,
  copies,
  groups,
  albums,
  collectionHref,
  fromUsername,
}: {
  recent: CardListItem[];
  cards: number;
  copies: number;
  groups: number;
  albums: number;
  collectionHref: string;
  fromUsername?: string;
}) {
  const thumbs = recent.slice(0, STRIP_THUMBS);
  const more = Math.max(cards - thumbs.length, 0);
  return (
    <section
      aria-label="Підсумок колекції"
      className="flex flex-col gap-4 rounded-panel border border-line bg-surface p-3 md:flex-row md:items-center md:justify-between md:px-5 md:py-4"
    >
      <div className="flex min-w-0 items-center gap-3">
        {thumbs.length > 0 && <span className="shrink-0 text-xs text-muted">Нещодавно</span>}
        {thumbs.length > 0 && (
          <ul role="list" className="-m-1.5 flex min-w-0 items-center gap-2 overflow-x-auto p-1.5">
            {thumbs.map((c) => (
              <li key={c.id} className="shrink-0">
                <Link
                  href={cardHref(c.id, fromUsername)}
                  title={c.caption}
                  aria-label={c.caption}
                  className="block w-10 rounded-photo transition-transform focus-visible:focus-ring motion-safe:hover:-translate-y-0.5"
                >
                  <CardImage path={c.image_path} alt="" sizes="40px" />
                </Link>
              </li>
            ))}
            {more > 0 && (
              <li className="shrink-0">
                <Link
                  href={collectionHref}
                  aria-label={`Ще ${more} ${plural(more, CARD_FORMS)} у колекції`}
                  className="inline-flex h-8 items-center rounded-full border border-line bg-surface-2 px-3 text-xs font-medium text-muted tabular-nums hover:text-fg focus-visible:focus-ring"
                >
                  +{more}
                </Link>
              </li>
            )}
          </ul>
        )}
      </div>

      <div className="grid shrink-0 grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4 md:flex md:items-center md:gap-8">
        <StatTile variant="inline" icon={GalleryVerticalEnd} value={cards} label={plural(cards, CARD_FORMS)} />
        {copies !== cards && (
          <StatTile variant="inline" icon={Copy} value={copies} label={plural(copies, COPY_FORMS)} />
        )}
        <StatTile variant="inline" icon={UsersRound} value={groups} label={plural(groups, GROUP_FORMS)} />
        {albums > 0 && (
          <StatTile variant="inline" icon={Disc3} value={albums} label={plural(albums, ALBUM_FORMS)} />
        )}
      </div>
    </section>
  );
}
