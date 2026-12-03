import Link from "next/link";
import { FilterX, GalleryVerticalEnd, Plus, SearchX } from "lucide-react";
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
import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { InlineAlert } from "@/components/ui/inline-alert";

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
      <InlineAlert tone="danger">
        Не вдалося завантажити {catalog ? "каталог" : "колекцію"}. Спробуйте оновити сторінку.
      </InlineAlert>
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
    const addAction = (
      <Link href="/add" className={buttonClasses()}>
        <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
        Додати першу картку
      </Link>
    );
    return (
      <div className="space-y-6">
        {tabs}
        {catalog ? (
          <EmptyState icon={GalleryVerticalEnd} title="У каталозі ще немає карток" action={addAction} />
        ) : filters.status !== "owned" ? (
          <EmptyState icon={GalleryVerticalEnd} title={empty[filters.status]} />
        ) : isOwner ? (
          <EmptyState icon={GalleryVerticalEnd} title="Карток ще немає" action={addAction} />
        ) : (
          <EmptyState icon={GalleryVerticalEnd} title={`У ${who} ще немає карток`} />
        )}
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
          <EmptyState
            icon={SearchX}
            headingLevel={3}
            title={`Сторінки ${filters.page} немає`}
            action={
              <Link
                href={buildCollectionHref(basePath, filters, { page: lastPage })}
                className={buttonClasses({ variant: "secondary" })}
              >
                Перейти на останню сторінку
              </Link>
            }
          />
        ) : total === 0 ? (
          <EmptyState
            icon={FilterX}
            headingLevel={3}
            title="За цими фільтрами нічого не знайдено"
            action={
              <Link
                href={buildCollectionHref(basePath, resetFilters(filters))}
                className={buttonClasses({ variant: "secondary" })}
              >
                Скинути фільтри
              </Link>
            }
          />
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
