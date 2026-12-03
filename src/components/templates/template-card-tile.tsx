import Link from "next/link";
import { CardImage } from "@/components/card-image";
import { cardAriaLabel, cardState } from "@/lib/templates/progress";
import type { TemplateItem } from "@/lib/types/template";

/** Плитка картки в перегляді темплейту: зелений шар = є, жовтий = в дорозі, решта без шару. */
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
      className="group block space-y-1 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
    >
      <div className="relative">
        <CardImage path={item.image_path} alt="" sizes="96px" />
        {state === "have" && (
          <>
            <span aria-hidden="true" className="absolute inset-0 rounded-md bg-green-600/45" />
            <span
              aria-hidden="true"
              className="absolute bottom-1 right-1 flex size-5 items-center justify-center rounded-full bg-green-700 text-xs font-bold text-white"
            >
              ✓
            </span>
          </>
        )}
        {state === "shipping" && (
          <>
            <span aria-hidden="true" className="absolute inset-0 rounded-md bg-yellow-300/55" />
            <span
              aria-hidden="true"
              className="absolute inset-x-0 bottom-1 mx-auto w-fit rounded-full bg-yellow-100 px-1.5 py-0.5 text-[10px] font-medium text-yellow-900 shadow-sm"
            >
              В дорозі
            </span>
          </>
        )}
      </div>
      <p className="line-clamp-2 text-[11px] leading-tight text-zinc-700 group-hover:underline">
        {item.caption}
      </p>
      {showMember && item.member_name && (
        <p className="truncate text-[11px] leading-tight text-zinc-500">{item.member_name}</p>
      )}
    </Link>
  );
}
