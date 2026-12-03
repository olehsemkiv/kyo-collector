import Link from "next/link";
import { listTags } from "@/lib/catalog/queries";
import {
  COLLECTION_PAGE_SIZE,
  buildCollectionHref,
  hasActiveFilters,
  parseCollectionParams,
  resetFilters,
  sanitizeCollectionFilters,
  type RawSearchParams,
} from "@/lib/collection/params";
import { pluralCards, totalPages } from "@/lib/collection/query-helpers";
import {
  listCatalog,
  listCatalogFacets,
  listCollection,
  listCollectionFacets,
} from "@/lib/collection/queries";
import { listMyStatuses } from "@/lib/collection/item-queries";
import { StatusTabs } from "./status-tabs";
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
  fromUsername,
  catalog,
}: {
  ownerId: string;
  basePath: string;
  rawParams: RawSearchParams;
  isOwner: boolean;
  ownerName?: string;
  /** Колекція друга: плитки ведуть на картку з `?from=<username>`. */
  fromUsername?: string;
  /** Режим каталогу: усі картки спільного каталогу, без статусів/дублікатів; на плитках — мій статус або «Додати в колекцію». */
  catalog?: { userId: string };
}) {
  const mode = catalog ? "catalog" : "collection";
  const parsed = parseCollectionParams(rawParams, { mode });
  const loadFacets = (groupId: string | null) =>
    catalog ? listCatalogFacets(groupId) : listCollectionFacets(ownerId, groupId, parsed.status);
  const loadPage = (f: typeof parsed) => (catalog ? listCatalog(f) : listCollection(ownerId, f));
  // Основний запит стартує паралельно з фасетами. Якщо санітизація щось змінила, перезапитуємо.
  const [facets, tags, firstPage] = await Promise.all([
    loadFacets(parsed.groupId),
    listTags(),
    loadPage(parsed),
  ]);
  const filters = sanitizeCollectionFilters(parsed, {
    groupIds: new Set(facets.groups.map((g) => g.id)),
    selected: parsed.groupId ? { members: facets.members, albums: facets.albums } : null,
    tagIds: new Set(tags.map((t) => t.id)),
  });
  const page =
    JSON.stringify(filters) === JSON.stringify(parsed)
      ? firstPage
      : await loadPage(filters);
  const { items, total, outOfRange } = page;
  const active = hasActiveFilters(filters);

  if (page.error || facets.error) {
    return (
      <p className="text-sm text-danger-ink" role="alert">
        Не вдалося завантажити {catalog ? "каталог" : "колекцію"}. Спробуйте оновити сторінку.
      </p>
    );
  }

  const tabs = catalog ? null : <StatusTabs basePath={basePath} filters={filters} />;
  const myStatuses = catalog
    ? await listMyStatuses(catalog.userId, items.map((c) => c.id))
    : undefined;

  if (total === 0 && !active) {
    const who = ownerName ?? "цього користувача";
    const empty: Record<string, string> = {
      have: isOwner ? "Немає карток зі статусом «В наявності»" : `У ${who} немає карток «В наявності»`,
      shipping: isOwner ? "Немає карток «В дорозі»" : `У ${who} немає карток «В дорозі»`,
      wishlist: isOwner ? "У Wishlist поки порожньо" : `У Wishlist ${who} поки порожньо`,
    };
    return (
      <div className="space-y-4">
        {tabs}
        <div className="space-y-2 text-sm text-muted">
          {catalog ? (
            <>
              <p>У каталозі ще немає карток</p>
              <Link href="/add" className="underline">
                Додати першу картку
              </Link>
            </>
          ) : filters.status !== "owned" ? (
            <p>{empty[filters.status]}</p>
          ) : isOwner ? (
            <>
              <p>Карток ще немає</p>
              <Link href="/add" className="underline">
                Додати першу картку
              </Link>
            </>
          ) : (
            <p>У {who} ще немає карток</p>
          )}
        </div>
      </div>
    );
  }

  const canonical = buildCollectionHref(basePath, filters);
  const lastPage = totalPages(total, COLLECTION_PAGE_SIZE);

  return (
    <div className="space-y-6">
    {tabs}
    <div className="grid grid-cols-1 gap-8 md:grid-cols-[16rem_1fr]">
      <CollectionFilters
        formKey={canonical}
        mode={mode}
        basePath={basePath}
        filters={filters}
        groups={facets.groups}
        members={facets.members}
        albums={facets.albums}
        tags={tags}
      />
      <section id="collection-results" className="min-w-0 space-y-4">
        <p role="status" aria-live="polite" className="text-sm text-muted">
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
          <div className="space-y-2 text-sm text-muted">
            <p>Сторінки {filters.page} немає</p>
            <Link
              href={buildCollectionHref(basePath, filters, { page: lastPage })}
              className="underline"
            >
              Перейти на останню сторінку
            </Link>
          </div>
        ) : total === 0 ? (
          <div className="space-y-2 text-sm text-muted">
            <p>За цими фільтрами нічого не знайдено</p>
            <Link href={buildCollectionHref(basePath, resetFilters(filters))} className="underline">
              Скинути фільтри
            </Link>
          </div>
        ) : (
          <>
            <CollectionGrid
              aside
              items={items}
              fromUsername={fromUsername}
              myStatuses={myStatuses}
              feature={catalog ? undefined : isOwner ? "toggle" : "badge"}
            />
            <Pagination basePath={basePath} filters={filters} total={total} />
          </>
        )}
      </section>
    </div>
    </div>
  );
}
