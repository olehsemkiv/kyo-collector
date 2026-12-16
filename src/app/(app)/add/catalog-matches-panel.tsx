"use client";

import Link from "next/link";
import { BookOpen } from "lucide-react";
import { CardImage } from "@/components/card-image";
import { QuickAdd } from "@/components/collection/quick-add";
import { QUICK_ADD_SCOPE_PROPS } from "@/components/collection/quick-add-scope";
import { StatusPhotoBadge } from "@/components/collection/status-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { cardHref } from "@/lib/friends/links";
import type { CollectionStatus } from "@/lib/collection/status";
import type { CatalogMatchRow, CatalogMatchesState } from "./use-catalog-matches";

export const CATALOG_MATCHES_ID = "catalog-matches";
const TITLE_ID = "catalog-matches-title";

type Ordered = { likely: CatalogMatchRow[]; rest: CatalogMatchRow[] };

/**
 * Права колонка `/add`: картки, що вже є в каталозі для обраної комбінації гурт / учасниця / альбом.
 * Збіги за назвою зверху, на кожній мініатюрі «+» (швидке додавання собі). Липка на `xl`.
 */
export function CatalogMatchesPanel({
  matches,
  ordered,
  summary,
}: {
  matches: Pick<CatalogMatchesState, "state" | "rows" | "mine" | "truncated" | "markAdded">;
  ordered: Ordered;
  /** «IVE · Gaeul · Love Dive»: поточна комбінація. */
  summary: string;
}) {
  const { state, rows, mine, truncated, markAdded } = matches;
  const showSections = ordered.likely.length > 0;

  return (
    <aside
      id={CATALOG_MATCHES_ID}
      aria-labelledby={TITLE_ID}
      className="flex min-h-0 scroll-mt-6 flex-col rounded-panel border border-line bg-surface p-4 xl:sticky xl:top-6 xl:max-h-[calc(100dvh-3rem)] xl:self-start"
    >
      <div className="flex shrink-0 items-baseline justify-between gap-2">
        <h2 id={TITLE_ID} className="text-base font-semibold text-fg">
          Уже є в каталозі
        </h2>
        {state === "ready" && (
          <span aria-live="polite" className="text-xs tabular-nums text-muted">
            {rows.length}
            <span className="sr-only"> карток</span>
          </span>
        )}
      </div>
      {summary && <p className="mt-0.5 shrink-0 truncate text-xs text-muted">{summary}</p>}

      <div
        aria-busy={state === "loading" || undefined}
        className="-mx-1.5 -mb-1.5 mt-0 max-h-[26rem] min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain p-1.5 xl:max-h-none"
      >
        {state === "idle" && (
          <div className="flex flex-col items-center gap-2 px-2 py-8 text-center">
            <BookOpen size={24} strokeWidth={1.75} aria-hidden="true" className="text-subtle" />
            <p className="text-sm text-muted">Оберіть гурт, учасницю й альбом — тут з’являться картки, що вже є</p>
          </div>
        )}
        {state === "loading" && (
          <div className="grid grid-cols-3 gap-2">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="aspect-[5/7]" />
            ))}
          </div>
        )}
        {state === "error" && <p className="py-4 text-xs text-muted">Не вдалося завантажити картки каталогу</p>}
        {state === "ready" && rows.length === 0 && <p className="py-4 text-sm text-muted">Таких карток ще немає</p>}
        {state === "ready" && rows.length > 0 && (
          <div className="space-y-4">
            {showSections ? (
              <>
                <Section variant="likely" rows={ordered.likely} mine={mine} onAdded={markAdded} />
                {ordered.rest.length > 0 && (
                  <Section variant="rest" rows={ordered.rest} mine={mine} onAdded={markAdded} />
                )}
              </>
            ) : (
              <Section variant="plain" rows={ordered.rest} mine={mine} onAdded={markAdded} />
            )}
          </div>
        )}
      </div>

      {state === "ready" && truncated && (
        <p className="mt-3 shrink-0 text-xs text-muted">
          Показано {rows.length} останніх — оберіть учасницю й альбом, щоб звузити
        </p>
      )}
    </aside>
  );
}

const SECTION_TITLES = {
  likely: { title: "Ймовірно, це та сама картка", className: "text-warning-ink" },
  rest: { title: "Інші картки", className: "text-muted" },
} as const;

/** `plain` — один список без заголовка (немає збігів за назвою). */
function Section({
  variant,
  rows,
  mine,
  onAdded,
}: {
  variant: "likely" | "rest" | "plain";
  rows: CatalogMatchRow[];
  mine: Record<string, CollectionStatus>;
  onAdded: (cardId: string, status: CollectionStatus) => void;
}) {
  const head = variant === "plain" ? null : SECTION_TITLES[variant];
  const headingId = head ? `catalog-matches-${variant}` : undefined;
  return (
    <section aria-labelledby={headingId} className="space-y-2">
      {head && (
        <h3 id={headingId} className={`text-xs font-medium ${head.className}`}>
          {head.title}
        </h3>
      )}
      <ul className="grid grid-cols-3 gap-2">
        {rows.map((r) => (
          <CatalogMatchThumb key={r.id} row={r} likely={variant === "likely"} status={mine[r.id] ?? null} onAdded={onAdded} />
        ))}
      </ul>
    </section>
  );
}

export function CatalogMatchThumb({
  row,
  likely,
  status,
  onAdded,
}: {
  row: CatalogMatchRow;
  likely: boolean;
  status: CollectionStatus | null;
  onAdded: (cardId: string, status: CollectionStatus) => void;
}) {
  return (
    <li
      {...QUICK_ADD_SCOPE_PROPS}
      className={`relative @container min-w-0 rounded-tile border border-line bg-surface p-1.5 lift-link${likely ? " ring-2 ring-warning" : ""}`}
    >
      <Link
        href={cardHref(row.id)}
        target="_blank"
        rel="noopener"
        className="group block space-y-1.5 rounded-photo focus-visible:focus-ring"
      >
        <div className="relative">
          <CardImage path={row.image_path} alt={row.caption} fit="cover" sizes="120px" />
          {status && (
            <StatusPhotoBadge
              status={status}
              label={status === "have" ? "У колекції" : undefined}
              className="absolute left-1.5 top-1.5"
            />
          )}
        </div>
        <p title={row.caption} className="relative truncate px-0.5 text-[12px] font-medium text-fg">
          {row.caption}
          <span className="sr-only"> (відкриється в новій вкладці)</span>
        </p>
      </Link>
      {!status && (
        <QuickAdd cardId={row.id} caption={row.caption} onAdded={onAdded} size="sm" />
      )}
    </li>
  );
}
