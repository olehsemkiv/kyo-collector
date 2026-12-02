import Link from "next/link";
import { CardImage } from "@/components/card-image";
import type { CardListItem } from "@/lib/types/card";

export function CardTile({ card, sizes }: { card: CardListItem; sizes: string }) {
  return (
    <Link href={`/cards/${card.id}`} className="group block space-y-2">
      <div className="relative">
        <CardImage path={card.image_path} alt={card.caption} fit="cover" sizes={sizes} />
        {card.quantity > 1 && (
          <span className="absolute right-1 top-1 rounded-full bg-zinc-900/80 px-2 py-0.5 text-xs font-medium text-white">
            ×{card.quantity}
          </span>
        )}
      </div>
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-zinc-900 group-hover:underline">
          {card.caption}
        </p>
        <p className="truncate text-xs text-zinc-500">
          {card.group.name}
          {card.member ? ` · ${card.member.name}` : ""}
          {card.album_title ? ` · ${card.album_title}` : ""}
        </p>
      </div>
    </Link>
  );
}
