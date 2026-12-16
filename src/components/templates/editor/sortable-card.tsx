"use client";

import { useSortable } from "@dnd-kit/react/sortable";
import { X } from "lucide-react";
import { CardImage } from "@/components/card-image";
import { cn } from "@/components/ui/cn";
import type { PickedCard } from "@/lib/templates/editor-state";

const REMOVE =
  "absolute right-1 top-1 grid size-6 place-items-center rounded-full bg-danger text-on-danger shadow-sm ring-2 ring-surface transition-colors hover:bg-danger-ink focus-visible:focus-ring";

/** Плитка картки в редакторі: перетягується мишею/пальцем/клавіатурою між позиціями й розділами. */
export function SortableCard({
  card,
  index,
  count,
  sectionKey,
  sectionFull,
  onRemove,
}: {
  card: PickedCard;
  index: number;
  count: number;
  sectionKey: string;
  /** Розділ заповнений: картки з інших розділів сюди не переносяться. */
  sectionFull: boolean;
  onRemove: () => void;
}) {
  const { ref, isDragSource, isDragging } = useSortable({
    id: card.id,
    index,
    group: sectionKey,
    type: "card",
    // Повний розділ не приймає картки з інших розділів.
    accept: (source) =>
      source.type === "card" &&
      !(sectionFull && (source as { initialGroup?: unknown }).initialGroup !== sectionKey),
    data: { caption: card.caption },
  });

  return (
    <li
      ref={ref}
      tabIndex={0}
      aria-roledescription="перетягувана картка"
      aria-label={`«${card.caption}», ${card.member_names ?? "уся група"}, позиція ${index + 1} з ${count}`}
      className={cn(
        "cursor-grab touch-manipulation select-none space-y-1 rounded-tile [-webkit-touch-callout:none] active:cursor-grabbing focus-visible:focus-ring",
        "[&_img]:pointer-events-none [&_img]:[-webkit-user-drag:none]",
        isDragSource && "opacity-40",
        isDragging && "shadow-pop ring-2 ring-accent",
      )}
    >
      <div className="relative">
        <CardImage path={card.image_path} alt="" sizes="96px" />
        <button
          type="button"
          className={REMOVE}
          onClick={onRemove}
          aria-label={`Прибрати «${card.caption}» з розділу`}
          title="Прибрати з розділу"
        >
          <X aria-hidden="true" className="size-3.5" strokeWidth={2.75} />
        </button>
      </div>
      <p className="truncate text-[11px] leading-tight text-fg" title={card.caption}>
        {card.caption}
      </p>
      <p className="truncate text-[11px] text-muted">{card.member_names ?? "Уся група"}</p>
    </li>
  );
}
