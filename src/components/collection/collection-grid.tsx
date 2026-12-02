import type { CardListItem } from "@/lib/types/card";
import { CardTile } from "./card-tile";

export function CollectionGrid({
  items,
  fromUsername,
}: {
  items: CardListItem[];
  fromUsername?: string;
}) {
  return (
    <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
      {items.map((c) => (
        <li key={c.id} className="min-w-0">
          <CardTile
            card={c}
            sizes="(min-width:1024px) 18vw, (min-width:640px) 30vw, 50vw"
            fromUsername={fromUsername}
          />
        </li>
      ))}
    </ul>
  );
}
