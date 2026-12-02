import Link from "next/link";
import { buildCollectionHref, type CollectionFilters } from "@/lib/collection/params";
import { STATUS_TABS } from "@/lib/collection/status";

/** Таби статусу над сіткою колекції (посилання; зміна табу скидає сторінку). */
export function StatusTabs({
  basePath,
  filters,
}: {
  basePath: string;
  filters: CollectionFilters;
}) {
  return (
    <nav aria-label="Статус карток" className="flex flex-wrap gap-2">
      {STATUS_TABS.map((t) => {
        const current = filters.status === t.value;
        return (
          <Link
            key={t.value}
            href={buildCollectionHref(basePath, filters, { status: t.value })}
            aria-current={current ? "page" : undefined}
            title={t.value === "owned" ? "В наявності + в дорозі" : undefined}
            className={
              current
                ? "rounded-full bg-zinc-900 px-4 py-1.5 text-sm font-medium text-white"
                : "rounded-full border border-zinc-300 px-4 py-1.5 text-sm text-zinc-700 hover:bg-zinc-50"
            }
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
