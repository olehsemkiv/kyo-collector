"use client";

import { useState } from "react";
import { CardImage } from "@/components/card-image";
import { TEMPLATE_LIMITS } from "@/lib/templates/limits";
import type { EditorSection, PickedCard } from "@/lib/templates/editor-state";
import type { Album, Group, Member } from "@/lib/types/catalog";
import { AlbumFillPicker } from "./album-picker";
import { CardPicker } from "./card-picker";

const ICON =
  "inline-flex size-8 items-center justify-center rounded-md border border-zinc-300 bg-white text-sm text-zinc-800 hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:cursor-not-allowed disabled:opacity-40";
const BTN =
  "min-h-9 rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-800 hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:cursor-not-allowed disabled:opacity-50";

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
    <section
      aria-label={label}
      className="space-y-3 rounded-lg border border-zinc-200 bg-white p-4"
    >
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
          className={`min-h-9 min-w-0 flex-1 basis-48 rounded-md border px-2 py-1 text-sm font-medium text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 ${
            titleMissing ? "border-red-500" : "border-zinc-300"
          }`}
        />
        <span className="text-xs text-zinc-500">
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
        <button type="button" className={BTN} onClick={onRemove}>
          Видалити розділ
        </button>
      </div>

      {section.cards.length === 0 ? (
        <p className="text-sm text-zinc-500">У розділі немає карток</p>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-3">
          {section.cards.map((c, i) => (
            <li key={c.id} className="space-y-1">
              <CardImage path={c.image_path} alt="" sizes="96px" />
              <p className="line-clamp-2 text-[11px] leading-tight text-zinc-800">{c.caption}</p>
              <p className="truncate text-[11px] text-zinc-500">{c.member_name ?? "Уся група"}</p>
              <div className="flex gap-1">
                <button
                  type="button"
                  className={ICON}
                  disabled={i === 0}
                  onClick={() => onMoveCard(c.id, -1)}
                  aria-label={`Посунути «${c.caption}» ліворуч`}
                >
                  ←
                </button>
                <button
                  type="button"
                  className={ICON}
                  disabled={i === section.cards.length - 1}
                  onClick={() => onMoveCard(c.id, 1)}
                  aria-label={`Посунути «${c.caption}» праворуч`}
                >
                  →
                </button>
                <button
                  type="button"
                  className={ICON}
                  onClick={() => onRemoveCard(c.id)}
                  aria-label={`Прибрати «${c.caption}» з розділу`}
                >
                  ×
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={BTN}
          aria-expanded={picking}
          onClick={() => setPicking((v) => !v)}
        >
          {picking ? "Сховати пошук" : "+ Картки"}
        </button>
        <button
          type="button"
          className={BTN}
          aria-expanded={filling}
          onClick={() => setFilling((v) => !v)}
        >
          {filling ? "Сховати" : "Заповнити з альбому"}
        </button>
      </div>
      {titleMissing && <p className="text-xs text-red-700">Вкажіть назву розділу</p>}
      {limitReason && !picking && <p className="text-xs text-amber-800">{limitReason}</p>}
      {fillNote && (
        <p role="status" className="text-xs text-amber-800">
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
    </section>
  );
}
