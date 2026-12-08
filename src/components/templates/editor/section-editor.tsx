"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useState } from "react";
import { CardImage } from "@/components/card-image";
import { Button, buttonClasses } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { inputCompactClasses } from "@/components/ui/form-controls";
import { Panel } from "@/components/ui/panel";
import { TEMPLATE_LIMITS } from "@/lib/templates/limits";
import type { EditorSection, PickedCard } from "@/lib/templates/editor-state";
import type { Album, Group, Member } from "@/lib/types/catalog";
import { AlbumFillPicker } from "./album-picker";
import { CardPicker } from "./card-picker";

/** Кнопка-іконка 36x36 (стрілки, «×»). */
const ICON = buttonClasses({ variant: "secondary", size: "sm", className: "size-9 px-0" });

/** Стрілки під карткою (по центру); «×» — кружечок у правому верхньому куті фото. */
const CARD_BTN =
  "grid place-items-center transition-colors focus-visible:focus-ring disabled:cursor-not-allowed disabled:opacity-35";
const CARD_MOVE = cn(
  CARD_BTN,
  "h-7 w-8 rounded-control bg-accent-soft text-accent-ink not-disabled:hover:bg-accent not-disabled:hover:text-on-accent",
);
const CARD_REMOVE = cn(
  CARD_BTN,
  "absolute right-1 top-1 size-6 rounded-full bg-danger text-on-danger shadow-sm ring-2 ring-surface hover:bg-danger-ink",
);

export function SectionEditor({
  section,
  index,
  count,
  totalCards,
  elsewhere,
  groups,
  members,
  albums,
  autoFocus,
  fillNote,
  titleMissing,
  onRename,
  onMove,
  onRemove,
  onFill,
  onToggleCard,
  onRemoveCard,
  onMoveCard,
}: {
  section: EditorSection;
  index: number;
  count: number;
  totalCards: number;
  /** card_id -> назва іншого розділу. */
  elsewhere: ReadonlyMap<string, string>;
  groups: Group[];
  members: Member[];
  albums: Album[];
  autoFocus: boolean;
  /** Повідомлення про пропущені при «Заповнити з альбому» (для цього розділу). */
  fillNote: string | null;
  /** Назва порожня — підсвічуємо поле (без назви зберегти не можна). */
  titleMissing: boolean;
  onRename: (title: string) => void;
  onMove: (dir: -1 | 1) => void;
  onRemove: () => void;
  onFill: (album: { id: string; title: string }, cards: PickedCard[]) => void;
  onToggleCard: (card: PickedCard, selected: boolean) => void;
  onRemoveCard: (id: string) => void;
  onMoveCard: (id: string, dir: -1 | 1) => void;
}) {
  const [picking, setPicking] = useState(false);
  const [filling, setFilling] = useState(false);
  const label = section.title.trim() || `Розділ ${index + 1}`;
  const sectionFull = section.cards.length >= TEMPLATE_LIMITS.cardsPerSection;
  const totalFull = totalCards >= TEMPLATE_LIMITS.cardsTotal;
  const limitReason = sectionFull
    ? `У розділі вже ${TEMPLATE_LIMITS.cardsPerSection} карток — це максимум`
    : totalFull
      ? `У темплейті вже ${TEMPLATE_LIMITS.cardsTotal} карток — це максимум`
      : null;
  const selectedIds = new Set(section.cards.map((c) => c.id));

  return (
    <Panel aria-label={label} className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={section.title}
          onChange={(e) => onRename(e.target.value)}
          maxLength={TEMPLATE_LIMITS.title}
          autoFocus={autoFocus}
          placeholder="Назва розділу"
          aria-label={`Назва розділу ${index + 1}`}
          aria-invalid={titleMissing}
          className={cn(
            inputCompactClasses,
            "min-h-9 min-w-0 flex-1 basis-48 font-medium",
            titleMissing && "border-danger",
          )}
        />
        <span className="text-xs text-muted tabular-nums">
          {section.cards.length}/{TEMPLATE_LIMITS.cardsPerSection}
        </span>
        <button
          type="button"
          className={ICON}
          disabled={index === 0}
          onClick={() => onMove(-1)}
          aria-label={`Підняти розділ «${label}» вгору`}
        >
          ↑
        </button>
        <button
          type="button"
          className={ICON}
          disabled={index === count - 1}
          onClick={() => onMove(1)}
          aria-label={`Опустити розділ «${label}» вниз`}
        >
          ↓
        </button>
        <Button variant="secondary" size="sm" className="h-9" onClick={onRemove}>
          Видалити розділ
        </Button>
      </div>

      {section.cards.length === 0 ? (
        <p className="text-sm text-muted">У розділі немає карток</p>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-3">
          {section.cards.map((c, i) => (
            <li key={c.id} className="space-y-1">
              <div className="relative">
                <CardImage path={c.image_path} alt="" sizes="96px" />
                <button
                  type="button"
                  className={CARD_REMOVE}
                  onClick={() => onRemoveCard(c.id)}
                  aria-label={`Прибрати «${c.caption}» з розділу`}
                  title="Прибрати з розділу"
                >
                  <X aria-hidden="true" className="size-3.5" strokeWidth={2.75} />
                </button>
              </div>
              <p className="truncate text-[11px] leading-tight text-fg" title={c.caption}>
                {c.caption}
              </p>
              <p className="truncate text-[11px] text-muted">{c.member_names ?? "Уся група"}</p>
              <div className="flex justify-center gap-1">
                <button
                  type="button"
                  className={CARD_MOVE}
                  disabled={i === 0}
                  onClick={() => onMoveCard(c.id, -1)}
                  aria-label={`Посунути «${c.caption}» ліворуч`}
                >
                  <ChevronLeft aria-hidden="true" className="size-4" strokeWidth={2.5} />
                </button>
                <button
                  type="button"
                  className={CARD_MOVE}
                  disabled={i === section.cards.length - 1}
                  onClick={() => onMoveCard(c.id, 1)}
                  aria-label={`Посунути «${c.caption}» праворуч`}
                >
                  <ChevronRight aria-hidden="true" className="size-4" strokeWidth={2.5} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          className="h-9"
          aria-expanded={picking}
          onClick={() => setPicking((v) => !v)}
        >
          {picking ? "Сховати пошук" : "+ Картки"}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          className="h-9"
          aria-expanded={filling}
          onClick={() => setFilling((v) => !v)}
        >
          {filling ? "Сховати" : "Заповнити з альбому"}
        </Button>
      </div>
      {titleMissing && <p className="text-xs text-danger-ink">Вкажіть назву розділу</p>}
      {limitReason && !picking && <p className="text-xs text-warning-ink">{limitReason}</p>}
      {fillNote && (
        <p role="status" className="text-xs text-warning-ink">
          {fillNote}
        </p>
      )}
      {filling && (
        <AlbumFillPicker groups={groups} albums={albums} disabled={!!limitReason} onFill={onFill} />
      )}
      {picking && (
        <CardPicker
          groups={groups}
          members={members}
          albums={albums}
          selectedIds={selectedIds}
          elsewhere={elsewhere}
          addDisabledReason={limitReason}
          onToggle={onToggleCard}
        />
      )}
    </Panel>
  );
}
