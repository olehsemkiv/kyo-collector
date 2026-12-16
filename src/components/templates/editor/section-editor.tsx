"use client";

import { useDroppable } from "@dnd-kit/react";
import { useState } from "react";
import { Button, buttonClasses } from "@/components/ui/button";
import { CardGrid } from "@/components/ui/card-grid";
import { cn } from "@/components/ui/cn";
import { inputCompactClasses } from "@/components/ui/form-controls";
import { Panel } from "@/components/ui/panel";
import { TEMPLATE_LIMITS } from "@/lib/templates/limits";
import type { EditorSection, PickedCard } from "@/lib/templates/editor-state";
import type { Album, Group, Member } from "@/lib/types/catalog";
import { AlbumFillPicker } from "./album-picker";
import { CardPicker } from "./card-picker";
import { SortableCard } from "./sortable-card";

/** Кнопка-іконка 36x36 (стрілки, «×»). */
const ICON = buttonClasses({ variant: "secondary", size: "sm", className: "size-9 px-0" });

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
        <EmptyDropZone sectionKey={section.key} />
      ) : (
        <CardGrid density="dense" aria-label={`Картки розділу «${label}»`}>
          {section.cards.map((c, i) => (
            <SortableCard
              key={c.id}
              card={c}
              index={i}
              count={section.cards.length}
              sectionKey={section.key}
              sectionFull={sectionFull}
              onRemove={() => onRemoveCard(c.id)}
            />
          ))}
        </CardGrid>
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

/** Порожній розділ: зона, куди можна скинути картку з іншого розділу. */
function EmptyDropZone({ sectionKey }: { sectionKey: string }) {
  const { ref, isDropTarget } = useDroppable({ id: `section:${sectionKey}`, type: "section", accept: "card" });
  return (
    <div
      ref={ref}
      className={cn(
        "rounded-tile border border-dashed border-line px-3 py-6 text-center text-sm text-muted interactive",
        isDropTarget && "border-accent bg-accent-soft text-accent-ink",
      )}
    >
      У розділі немає карток — перетягніть сюди або додайте через «+ Картки»
    </div>
  );
}
