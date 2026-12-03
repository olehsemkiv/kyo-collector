import Link from "next/link";
import { Check, Truck } from "lucide-react";
import { CardImage } from "@/components/card-image";
import { CARD_TILE_SIZES } from "@/components/ui/card-grid";
import { PhotoBadge } from "@/components/ui/photo-badge";
import { cardAriaLabel, cardState } from "@/lib/templates/progress";
import type { TemplateItem } from "@/lib/types/template";

/**
 * Плитка картки в перегляді темплейту: зелений шар = є, бурштиновий = в дорозі, решта без шару.
 * Стан доступний тестам і стилям через `data-state="have|shipping|none"`.
 */
export function TemplateCardTile({
  item,
  fromUsername,
  showMember,
}: {
  item: TemplateItem;
  /** Колекція друга: сторінка картки покаже «← До колекції …». */
  fromUsername?: string;
  showMember: boolean;
}) {
  const state = cardState(item.status);
  const href = fromUsername
    ? `/cards/${item.card_id}?from=${encodeURIComponent(fromUsername)}`
    : `/cards/${item.card_id}`;
  return (
    <Link
      href={href}
      aria-label={cardAriaLabel(item.caption, state)}
      data-state={state === "have" || state === "shipping" ? state : "none"}
      className="group block space-y-1.5 rounded-tile border border-line bg-surface p-2 lift focus-visible:focus-ring"
    >
      <div className="relative">
        <CardImage path={item.image_path} alt="" sizes={CARD_TILE_SIZES} />
        {state === "have" && (
          <>
            <span
              aria-hidden="true"
              className="absolute inset-0 rounded-photo bg-photo-have opacity-30"
            />
            <PhotoBadge
              shape="circle"
              tone="have"
              icon={Check}
              className="absolute bottom-1.5 right-1.5"
            />
          </>
        )}
        {state === "shipping" && (
          <>
            <span
              aria-hidden="true"
              className="absolute inset-0 rounded-photo bg-photo-shipping opacity-35"
            />
            <PhotoBadge
              tone="shipping"
              icon={Truck}
              className="absolute inset-x-0 bottom-1.5 mx-auto w-fit"
            >
              В дорозі
            </PhotoBadge>
          </>
        )}
      </div>
      <p className="line-clamp-2 px-0.5 text-xs leading-tight text-fg">{item.caption}</p>
      {showMember && item.member_name && (
        <p className="truncate px-0.5 text-xs leading-tight text-muted">{item.member_name}</p>
      )}
    </Link>
  );
}
