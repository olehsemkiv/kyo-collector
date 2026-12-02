import Link from "next/link";
import { CardImage } from "@/components/card-image";
import { cardSubtitle } from "@/lib/catalog/display";
import type { CardListItem } from "@/lib/types/card";
import { StatusBadge } from "./status-badge";

export function CardTile({
  card,
  sizes,
  fromUsername,
}: {
  card: CardListItem;
  sizes: string;
  /** Колекція друга: сторінка картки покаже «← До колекції …». */
  fromUsername?: string;
}) {
  const href = fromUsername
    ? `/cards/${card.id}?from=${encodeURIComponent(fromUsername)}`
    : `/cards/${card.id}`;
  return (
    <Link href={href} className="group block space-y-2">
      <div className="relative">
        <CardImage path={card.image_path} alt={card.caption} fit="cover" sizes={sizes} />
        {card.status && card.status !== "have" && (
          <StatusBadge status={card.status} className="absolute left-1 top-1 shadow-sm" />
        )}
        {card.status !== "wishlist" && card.quantity > 1 && (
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
          {cardSubtitle({
            groupName: card.group.name,
            memberName: card.member?.name,
            albumTitle: card.album_title,
            groupKind: card.group.kind,
          })}
        </p>
      </div>
    </Link>
  );
}
