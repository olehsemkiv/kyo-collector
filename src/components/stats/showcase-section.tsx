import Link from "next/link";
import { Star } from "lucide-react";
import { CollectionGrid } from "@/components/collection/collection-grid";
import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { InlineAlert } from "@/components/ui/inline-alert";
import { Panel } from "@/components/ui/panel";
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
    <Panel
      icon={Star}
      title="Вітрина"
      description={isOwner && !error ? `${items.length} / ${SHOWCASE_LIMIT}` : undefined}
    >
      {error ? (
        <InlineAlert tone="danger">
          Не вдалося завантажити вітрину. Спробуйте оновити сторінку.
        </InlineAlert>
      ) : items.length === 0 ? (
        <EmptyState
          icon={Star}
          headingLevel={3}
          title="Вітрина порожня"
          description={`Позначте зірочкою ☆ до ${SHOWCASE_LIMIT} найкращих карток — у колекції чи на сторінці картки`}
          action={
            <Link href="/cards" className={buttonClasses({ variant: "secondary" })}>
              До колекції
            </Link>
          }
        />
      ) : (
        <CollectionGrid
          items={items}
          fromUsername={fromUsername}
          feature={isOwner ? "toggle" : undefined}
        />
      )}
    </Panel>
  );
}
