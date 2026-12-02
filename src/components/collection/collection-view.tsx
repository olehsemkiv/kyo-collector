import Link from "next/link";
import { listTags } from "@/lib/catalog/queries";
import {
  COLLECTION_PAGE_SIZE,
  buildCollectionHref,
  hasActiveFilters,
  parseCollectionParams,
  sanitizeCollectionFilters,
  type RawSearchParams,
} from "@/lib/collection/params";
import { pluralCards, totalPages } from "@/lib/collection/query-helpers";
import { listCollection, listCollectionFacets } from "@/lib/collection/queries";
import { ActiveFilterChips } from "./active-filter-chips";
import { CollectionFilters } from "./collection-filters";
import { CollectionGrid } from "./collection-grid";
import { Pagination } from "./pagination";

export async function CollectionView({
  ownerId,
  basePath,
  rawParams,
  isOwner,
  ownerName,
}: {
  ownerId: string;
  basePath: string;
  rawParams: RawSearchParams;
  isOwner: boolean;
  ownerName?: string;
}) {
  const parsed = parseCollectionParams(rawParams);
  // Основний запит стартує паралельно з фасетами. Якщо санітизація щось змінила, перезапитуємо.
  const [facets, tags, firstPage] = await Promise.all([
    listCollectionFacets(ownerId, parsed.groupId),
    listTags(),
    listCollection(ownerId, parsed),
  ]);
  const filters = sanitizeCollectionFilters(parsed, {
    groupIds: new Set(facets.groups.map((g) => g.id)),
    selected: parsed.groupId ? { members: facets.members, albums: facets.albums } : null,
    tagIds: new Set(tags.map((t) => t.id)),
  });
  const page =
    JSON.stringify(filters) === JSON.stringify(parsed)
      ? firstPage
      : await listCollection(ownerId, filters);
  const { items, total, outOfRange } = page;
  const active = hasActiveFilters(filters);

  if (page.error || facets.error) {
    return (
      <p className="text-sm text-red-700" role="alert">
        Не вдалося завантажити колекцію. Спробуйте оновити сторінку.
      </p>
    );
  }

  if (total === 0 && !active) {
    return (
      <div className="space-y-2 text-sm text-zinc-600">
        {isOwner ? (
          <>
            <p>Карток ще немає</p>
            <Link href="/cards/new" className="underline">
              Додати першу картку
            </Link>
          </>
        ) : (
          <p>У {ownerName ?? "цього користувача"} ще немає карток</p>
        )}
      </div>
    );
  }

  const canonical = buildCollectionHref(basePath, filters);
  const lastPage = totalPages(total, COLLECTION_PAGE_SIZE);

  return (
    <div className="grid grid-cols-1 gap-8 md:grid-cols-[16rem_1fr]">
      <CollectionFilters
        formKey={canonical}
        basePath={basePath}
        filters={filters}
        groups={facets.groups}
        members={facets.members}
        albums={facets.albums}
        tags={tags}
      />
      <section id="collection-results" className="min-w-0 space-y-4">
        <p role="status" aria-live="polite" className="text-sm text-zinc-600">
          Знайдено {total} {pluralCards(total)}
        </p>
        <ActiveFilterChips
          basePath={basePath}
          filters={filters}
          groups={facets.groups}
          members={facets.members}
          albums={facets.albums}
          tags={tags}
        />
        {outOfRange ? (
          <div className="space-y-2 text-sm text-zinc-600">
            <p>Сторінки {filters.page} немає</p>
            <Link
              href={buildCollectionHref(basePath, filters, { page: lastPage })}
              className="underline"
            >
              Перейти на останню сторінку
            </Link>
          </div>
        ) : total === 0 ? (
          <div className="space-y-2 text-sm text-zinc-600">
            <p>За цими фільтрами нічого не знайдено</p>
            <Link href={basePath} className="underline">
              Скинути фільтри
            </Link>
          </div>
        ) : (
          <>
            <CollectionGrid items={items} />
            <Pagination basePath={basePath} filters={filters} total={total} />
          </>
        )}
      </section>
    </div>
  );
}
