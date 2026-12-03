import Link from "next/link";
import { CardImage } from "@/components/card-image";
import { cardSubtitle } from "@/lib/catalog/display";
import type { CardListItem } from "@/lib/types/card";
import type { CollectionStatus } from "@/lib/collection/status";
import { canFeature } from "@/lib/collection/showcase";
import { AddToCollection } from "./add-to-collection";
import { FeatureToggle } from "./feature-toggle";
import { FeaturedBadge } from "./featured-badge";
import { StatusBadge } from "./status-badge";

export function CardTile({
  card,
  sizes,
  fromUsername,
  catalogAction,
  feature,
}: {
  card: CardListItem;
  sizes: string;
  /** Колекція друга: сторінка картки покаже «← До колекції …». */
  fromUsername?: string;
  /** Режим каталогу: під плиткою мій статус або «Додати в колекцію» (поза посиланням). */
  catalogAction?: { myStatus: CollectionStatus | null };
  /** Зірочка вітрини: `toggle` — моя колекція (кнопка), `badge` — чужа (неклікабельна ★). */
  feature?: "toggle" | "badge";
}) {
  const href = fromUsername
    ? `/cards/${card.id}?from=${encodeURIComponent(fromUsername)}`
    : `/cards/${card.id}`;
  const link = (
    <Link href={href} className="group block space-y-2">
      <div className="relative">
        <CardImage path={card.image_path} alt={card.caption} fit="cover" sizes={sizes} />
        {card.status && card.status !== "have" && (
          <StatusBadge status={card.status} className="absolute left-1 top-1 shadow-sm" />
        )}
        {card.status !== "wishlist" && card.quantity > 1 && (
          <span className="absolute bottom-1 right-1 rounded-full bg-zinc-900/80 px-2 py-0.5 text-xs font-medium text-white">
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
  if (feature && !catalogAction) {
    const star =
      feature === "toggle" ? (
        canFeature(card.status) && (
          <FeatureToggle cardId={card.id} featured={!!card.featured} caption={card.caption} />
        )
      ) : (
        card.featured && <FeaturedBadge />
      );
    // Кнопка поза <Link>; обгортка відраховує позицію від зображення (aspect-блок — верх плитки).
    return (
      <div className="relative">
        {link}
        {star}
      </div>
    );
  }
  if (!catalogAction) return link;
  return (
    <div className="space-y-2">
      {link}
      {catalogAction.myStatus ? (
        <p className="flex items-center gap-2 text-xs text-zinc-600">
          У колекції · <StatusBadge status={catalogAction.myStatus} always />
        </p>
      ) : (
        <AddToCollection cardId={card.id} caption={card.caption} compact />
      )}
    </div>
  );
}
