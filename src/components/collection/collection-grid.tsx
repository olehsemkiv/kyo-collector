import type { CardListItem } from "@/lib/types/card";
import type { CollectionStatus } from "@/lib/collection/status";
import { CARD_TILE_SIZES, CardGrid } from "@/components/ui/card-grid";
import { CardTile } from "./card-tile";

export function CollectionGrid({
  items,
  fromUsername,
  myStatuses,
  feature,
  aside = false,
}: {
  items: CardListItem[];
  fromUsername?: string;
  /** Лише в каталозі: мої статуси карток (немає запису — кнопка «Додати в колекцію»). */
  myStatuses?: Map<string, CollectionStatus>;
  /** Зірочка вітрини на плитках (моя колекція — кнопка, чужа — значок). */
  feature?: "toggle" | "badge";
  /** Поруч бічна панель (фільтри, альбоми): 6 колонок з вужчого контейнера. */
  aside?: boolean;
}) {
  return (
    <CardGrid density={aside ? "aside" : "full"}>
      {items.map((c) => (
        <li key={c.id} className="min-w-0">
          <CardTile
            card={c}
            sizes={CARD_TILE_SIZES}
            fromUsername={fromUsername}
            feature={feature}
            catalogAction={myStatuses ? { myStatus: myStatuses.get(c.id) ?? null } : undefined}
          />
        </li>
      ))}
    </CardGrid>
  );
}
