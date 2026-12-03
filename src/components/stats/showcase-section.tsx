import Link from "next/link";
import { CollectionGrid } from "@/components/collection/collection-grid";
import { SHOWCASE_LIMIT } from "@/lib/collection/showcase";
import type { CardListItem } from "@/lib/types/card";

/** Вітрина профілю: до 12 карток із зірочкою. Порожню вітрину друга не показуємо. */
export function ShowcaseSection({
  items,
  error,
  isOwner,
  fromUsername,
}: {
  items: CardListItem[];
  error: boolean;
  isOwner: boolean;
  fromUsername?: string;
}) {
  if (!error && items.length === 0 && !isOwner) return null;
  return (
    <section className="space-y-4" aria-labelledby="showcase-title">
      <div className="flex flex-wrap items-baseline gap-3">
        <h2 id="showcase-title" className="text-lg font-semibold text-zinc-900">
          Вітрина
        </h2>
        {isOwner && !error && (
          <span className="text-sm text-zinc-500">
            {items.length} / {SHOWCASE_LIMIT}
          </span>
        )}
      </div>
      {error ? (
        <p className="text-sm text-red-700" role="alert">
          Не вдалося завантажити вітрину. Спробуйте оновити сторінку.
        </p>
      ) : items.length === 0 ? (
        <div className="space-y-2 text-sm text-zinc-600">
          <p>
            Позначте зірочкою ☆ до {SHOWCASE_LIMIT} найкращих карток — у колекції чи на сторінці
            картки
          </p>
          <Link href="/cards" className="underline">
            До колекції →
          </Link>
        </div>
      ) : (
        <CollectionGrid
          items={items}
          fromUsername={fromUsername}
          feature={isOwner ? "toggle" : undefined}
        />
      )}
    </section>
  );
}
