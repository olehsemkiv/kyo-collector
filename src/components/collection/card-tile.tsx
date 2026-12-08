import Link from "next/link";
import { CardImage } from "@/components/card-image";
import { cardSubtitle, memberLabel } from "@/lib/catalog/display";
import type { CardListItem } from "@/lib/types/card";
import type { CollectionStatus } from "@/lib/collection/status";
import { canFeature } from "@/lib/collection/showcase";
import { cardHref } from "@/lib/friends/links";
import { FeatureToggle } from "./feature-toggle";
import { FeaturedBadge } from "./featured-badge";
import { QuickAdd } from "./quick-add";
import { QUICK_ADD_SCOPE_PROPS } from "./quick-add-scope";
import { PhotoBadge } from "@/components/ui/photo-badge";
import { StatusPhotoBadge } from "./status-badge";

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
  /** Режим каталогу: мій статус на фото або кругла «+» (меню статусів) у правому куті фото, поза посиланням. */
  catalogAction?: { myStatus: CollectionStatus | null };
  /** Зірочка вітрини: `toggle` — моя колекція (кнопка), `badge` — чужа (неклікабельна ★). */
  feature?: "toggle" | "badge";
}) {
  const href = cardHref(card.id, fromUsername);
  // Статус на фото: у каталозі — «У колекції» для have; у колекції — лише «В дорозі»/«Wishlist».
  const photoStatus = catalogAction ? catalogAction.myStatus : card.status;
  const showStatus = photoStatus && (catalogAction || photoStatus !== "have");
  const subtitle = cardSubtitle({
    groupName: card.group.name,
    memberName: memberLabel(card.members),
    albumTitle: card.album_title,
    groupKind: card.group.kind,
  });
  const link = (
    <Link
      href={href}
      className="group block space-y-2 rounded-photo focus-visible:focus-ring"
    >
      <div className="relative">
        <CardImage path={card.image_path} alt={card.caption} fit="cover" sizes={sizes} />
        {showStatus && photoStatus && (
          <StatusPhotoBadge
            status={photoStatus}
            label={catalogAction && photoStatus === "have" ? "У колекції" : undefined}
            className="absolute left-1.5 top-1.5"
          />
        )}
        {card.status !== "wishlist" && card.quantity > 1 && (
          <PhotoBadge className="absolute bottom-1.5 right-1.5 tabular-nums">×{card.quantity}</PhotoBadge>
        )}
      </div>
      <div className="min-w-0 px-0.5 pb-0.5">
        <p title={card.caption} className="truncate text-[13px] font-semibold text-fg">
          {card.caption}
        </p>
        <p title={subtitle} className="truncate text-xs text-muted interactive group-hover:text-fg">
          {subtitle}
        </p>
      </div>
    </Link>
  );
  // Плитка: панель із рамкою; кнопка зірочки/дія каталогу лежать поза <Link>, позиція — відносно панелі.
  const panel = (children: React.ReactNode) => (
    <div
      {...QUICK_ADD_SCOPE_PROPS}
      className="relative flex h-full flex-col gap-2 @container rounded-tile border border-line bg-surface p-2 lift-link"
    >
      {children}
    </div>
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
    return panel(
      <>
        {link}
        {star}
      </>,
    );
  }
  if (!catalogAction) return panel(link);
  return panel(
    <>
      {link}
      {!catalogAction.myStatus && <QuickAdd cardId={card.id} caption={card.caption} />}
    </>,
  );
}
