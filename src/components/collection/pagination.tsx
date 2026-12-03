import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { COLLECTION_PAGE_SIZE, buildCollectionHref, type CollectionFilters } from "@/lib/collection/params";
import { totalPages } from "@/lib/collection/query-helpers";
import { buttonClasses } from "@/components/ui/button";

const PAGE_BUTTON = buttonClasses({ variant: "secondary", size: "sm", className: "rounded-full" });
const OFF = "pointer-events-none opacity-50";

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
        <Link rel="prev" className={PAGE_BUTTON} href={buildCollectionHref(basePath, filters, { page: page - 1 })}>
          <ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" />
          Попередня
        </Link>
      ) : (
        <span aria-hidden="true" className={`${PAGE_BUTTON} ${OFF}`}>
          <ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" />
          Попередня
        </span>
      )}
      <span className="text-sm text-muted tabular-nums">
        Сторінка {page} з {pages}
      </span>
      {page < pages ? (
        <Link rel="next" className={PAGE_BUTTON} href={buildCollectionHref(basePath, filters, { page: page + 1 })}>
          Наступна
          <ChevronRight size={16} strokeWidth={1.75} aria-hidden="true" />
        </Link>
      ) : (
        <span aria-hidden="true" className={`${PAGE_BUTTON} ${OFF}`}>
          Наступна
          <ChevronRight size={16} strokeWidth={1.75} aria-hidden="true" />
        </span>
      )}
    </nav>
  );
}
