import Link from "next/link";
import { FilterX, GalleryVerticalEnd, Plus, SearchX } from "lucide-react";
import { listAllAlbums, listAllMembers, listGroups, listTags } from "@/lib/catalog/queries";
import {
  COLLECTION_PAGE_SIZE,
  buildCollectionHref,
  hasActiveFilters,
  parseCollectionParams,
  resetFilters,
  sanitizeCollectionFilters,
  type OwnerMaps,
  type RawSearchParams,
} from "@/lib/collection/params";
import { pluralCards, totalPages } from "@/lib/collection/query-helpers";
import { buildFilterOptions } from "@/lib/collection/filter-options";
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
  const loadFacets = () =>
    catalog ? listCatalogFacets() : listCollectionFacets(ownerId, parsed.status);
  const loadPage = (f: typeof parsed, maps: OwnerMaps) =>
    catalog ? listCatalog(f, maps) : listCollection(ownerId, f, maps);
  // Мапи «учасниця/альбом -> гурт» — з кешованих каталожних списків (не з фасетів), тож сторінка
  // стартує паралельно з фасетами; якщо санітизація змінила фільтри, сторінку перезавантажуємо.
  const [allGroups, allMembers, allAlbums] = await Promise.all([
    listGroups(),
    listAllMembers(),
    listAllAlbums(),
  ]);
  const maps: OwnerMaps = {
    memberGroup: new Map(allMembers.map((m) => [m.id, m.group_id])),
    albumGroup: new Map(allAlbums.map((a) => [a.id, a.group_id])),
  };
  const [facets, tags, earlyPage] = await Promise.all([
    loadFacets(),
    listTags(),
    loadPage(parsed, maps),
  ]);
  const filters = sanitizeCollectionFilters(parsed, {
    groupIds: new Set(facets.groups.map((g) => g.id)),
    members: facets.members,
    albums: facets.albums,
    tagIds: new Set(tags.map((t) => t.id)),
    soloGroupIds: new Set(allGroups.filter((g) => g.kind === "solo").map((g) => g.id)),
  });
  const page =
    JSON.stringify(filters) === JSON.stringify(parsed) ? earlyPage : await loadPage(filters, maps);
  const options = buildFilterOptions({
    facets,
    groups: allGroups,
    members: allMembers,
    albums: allAlbums,
    scope: catalog ? "catalog" : "collection",
  });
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
        options={options}
        tags={tags}
      />
      <section id="collection-results" className="min-w-0 space-y-4">
        <p role="status" aria-live="polite" className="text-sm text-muted">
          Знайдено {total} {pluralCards(total)}
        </p>
        <ActiveFilterChips
          basePath={basePath}
          filters={filters}
          options={options}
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
