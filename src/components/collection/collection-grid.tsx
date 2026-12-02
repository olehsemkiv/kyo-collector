import type { CardListItem } from "@/lib/types/card";
import type { CollectionStatus } from "@/lib/collection/status";
import { CardTile } from "./card-tile";

export function CollectionGrid({
  items,
  fromUsername,
  myStatuses,
}: {
  items: CardListItem[];
  fromUsername?: string;
  /** Лише в каталозі: мої статуси карток (немає запису — кнопка «Додати в колекцію»). */
  myStatuses?: Map<string, CollectionStatus>;
}) {
  return (
    <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
      {items.map((c) => (
        <li key={c.id} className="min-w-0">
          <CardTile
            card={c}
            sizes="(min-width:1024px) 18vw, (min-width:640px) 30vw, 50vw"
            fromUsername={fromUsername}
            catalogAction={myStatuses ? { myStatus: myStatuses.get(c.id) ?? null } : undefined}
          />
        </li>
      ))}
    </ul>
  );
}
