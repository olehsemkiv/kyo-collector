import Link from "next/link";
import { COLLECTION_PAGE_SIZE, buildCollectionHref, type CollectionFilters } from "@/lib/collection/params";
import { totalPages } from "@/lib/collection/query-helpers";

const LINK = "rounded-md border border-zinc-300 px-3 py-1.5 text-sm text-zinc-700 hover:bg-zinc-100";
const OFF = "rounded-md border border-zinc-200 px-3 py-1.5 text-sm text-zinc-400";

export function Pagination({
  basePath,
  filters,
  total,
}: {
  basePath: string;
  filters: CollectionFilters;
  total: number;
}) {
  const pages = totalPages(total, COLLECTION_PAGE_SIZE);
  if (pages <= 1) return null;
  const page = Math.min(filters.page, pages);
  return (
    <nav aria-label="Пагінація" className="flex items-center justify-center gap-4 pt-2">
      {page > 1 ? (
        <Link rel="prev" className={LINK} href={buildCollectionHref(basePath, filters, { page: page - 1 })}>
          ← Попередня
        </Link>
      ) : (
        <span aria-disabled="true" className={OFF}>
          ← Попередня
        </span>
      )}
      <span className="text-sm text-zinc-600">
        Сторінка {page} з {pages}
      </span>
      {page < pages ? (
        <Link rel="next" className={LINK} href={buildCollectionHref(basePath, filters, { page: page + 1 })}>
          Наступна →
        </Link>
      ) : (
        <span aria-disabled="true" className={OFF}>
          Наступна →
        </span>
      )}
    </nav>
  );
}
