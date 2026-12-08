import Link from "next/link";
import { CardImage } from "@/components/card-image";
import { FeatureToggle } from "@/components/collection/feature-toggle";
import { cn } from "@/components/ui/cn";
import { cardSubtitle, memberLabel } from "@/lib/catalog/display";
import {
  SHOWCASE_HERO_SIZES,
  SHOWCASE_ITEM_SIZES,
  showcaseTilt,
} from "@/lib/collection/showcase-layout";
import { cardHref } from "@/lib/friends/links";
import type { CardListItem } from "@/lib/types/card";

/**
 * Картка на сцені вітрини: «предмет на сцені», а не плитка в сітці. Фото з кільцем і ореолом,
 * голограма при наведенні/фокусі, підпис завжди видно. Зірочка власника лежить поза <Link>.
 */
export function ShowcaseCard({
  card,
  index,
  className,
  fromUsername,
  isOwner,
}: {
  card: CardListItem;
  index: number;
  /** Розмірні класи з `showcaseLayout`. */
  className: string;
  fromUsername?: string;
  isOwner: boolean;
}) {
  const hero = index === 0;
  const subtitle = cardSubtitle({
    groupName: card.group.name,
    memberName: memberLabel(card.members),
    albumTitle: card.album_title,
    groupKind: card.group.kind,
  });
  return (
    <li
      className={cn("stage-item", className)}
      style={{ "--tilt": `${showcaseTilt(index)}deg` } as React.CSSProperties}
      data-hero={hero ? "" : undefined}
    >
      <div className="stage-lift relative">
        <Link
          href={cardHref(card.id, fromUsername)}
          className="group block space-y-2.5 rounded-photo focus-visible:focus-ring"
        >
          <div className="relative">
            <span aria-hidden="true" className="stage-halo" />
            <div className="relative rounded-photo ring-1 ring-stage-ring">
              <CardImage
                path={card.image_path}
                alt={card.caption}
                fit="cover"
                sizes={hero ? SHOWCASE_HERO_SIZES : SHOWCASE_ITEM_SIZES}
              />
              <span
                aria-hidden="true"
                className={cn("holo", hero && "holo-idle")}
              />
            </div>
          </div>
          <div className="min-w-0 px-0.5">
            <p
              title={card.caption}
              className={cn(
                "truncate font-semibold text-stage-fg",
                hero ? "text-[15px]" : "text-[13px]",
              )}
            >
              {card.caption}
            </p>
            <p title={subtitle} className="truncate text-xs text-stage-muted">
              {subtitle}
            </p>
          </div>
        </Link>
        {isOwner && (
          <FeatureToggle
            cardId={card.id}
            featured={!!card.featured}
            caption={card.caption}
          />
        )}
      </div>
    </li>
  );
}
