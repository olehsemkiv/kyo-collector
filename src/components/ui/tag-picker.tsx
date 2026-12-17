"use client";

import { X } from "lucide-react";
import { ChoiceChip } from "@/components/ui/choice-chip";
import { SelectMenu, type SelectOption } from "@/components/ui/select-menu";
import { mergeTagSelection, primarySelection, restSelection, splitFilterTags, splitTags } from "@/lib/catalog/tag-split";

type Tag = { id: string; name: string; is_system: boolean };

type Props = {
  /** Префікс `id` контролів. */
  idPrefix: string;
  /** Ім'я полів форми (і чипи, і hidden-значення «Інших тегів»): `tag` у фільтрах, `tagIds` у формі. */
  name: string;
  tags: Tag[];
  /** Поточний вибір (усі теги, основні й решта). */
  selected: string[];
  /**
   * Керований режим (форма картки): чипи й «Інші теги» повертають новий повний вибір,
   * вибрані не-основні теги показуються чипами з «×».
   */
  onChange?: (ids: string[]) => void;
  /** Режим фільтрів: чипи основних некеровані (форма сама сабмітить), «Інші теги» повідомляють лише свою частину. */
  onCommitRest?: (restIds: string[]) => void;
  busy?: boolean;
  /** Ліміт тегів на картку (лише керований режим): при досягненні нові не додаються. */
  max?: number;
  /** `filter` — основні чипи «Альбом, POB, Other» (фільтри); за замовчуванням — системні теги (форма). */
  primaryMode?: "system" | "filter";
  /** Текст при досягненні ліміту (типово — про теги на картку). */
  limitNote?: string;
};

/**
 * Теги без стіни чипів: основні (системні) — чипами, решта — полем «Інші теги…» з пошуком.
 * Вибрані не-основні теги видно завжди (у полі; у керованому режимі — ще й чипами з «×»).
 */
export function TagPicker({ idPrefix, name, tags, selected, onChange, onCommitRest, busy, max, primaryMode = "system", limitNote }: Props) {
  const { primary, rest } = primaryMode === "filter" ? splitFilterTags(tags) : splitTags(tags);
  const restOptions: SelectOption[] = rest.map((t) => ({ value: t.id, label: t.name }));
  const restValue = restSelection(selected, rest);
  const primaryValue = primarySelection(selected, primary);
  const controlled = onChange !== undefined;
  const atLimit = max !== undefined && selected.length >= max;
  const labelId = `${idPrefix}-more-label`;

  function toggle(id: string) {
    if (!onChange) return;
    if (selected.includes(id)) onChange(selected.filter((x) => x !== id));
    else if (!atLimit) onChange([...selected, id]);
  }

  function commitRest(values: string[]) {
    if (onCommitRest) onCommitRest(values);
    else if (onChange) {
      // Перевищити ліміт у списку не можна (`maxSelected`), тож обрізання тут — лише страховка.
      const merged = mergeTagSelection(primaryValue, values);
      onChange(max !== undefined ? merged.slice(0, max) : merged);
    }
  }

  return (
    <div className="space-y-2.5">
      {primary.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {primary.map((t) => (
            <ChoiceChip
              key={t.id}
              label={t.name}
              id={`${idPrefix}-${t.id}`}
              name={name}
              value={t.id}
              {...(controlled
                ? {
                    checked: selected.includes(t.id),
                    onChange: () => toggle(t.id),
                    disabled: atLimit && !selected.includes(t.id),
                  }
                : { defaultChecked: selected.includes(t.id) })}
            />
          ))}
        </div>
      )}
      {rest.length > 0 && (
        <div>
          <span id={labelId} className="sr-only">
            Інші теги
          </span>
          <SelectMenu
            id={`${idPrefix}-more`}
            name={name}
            labelId={labelId}
            label="Інші теги"
            multiple
            searchable
            options={restOptions}
            value={restValue}
            placeholder="Інші теги…"
            searchPlaceholder="Пошук тегу…"
            busy={busy}
            maxSelected={max !== undefined ? Math.max(restValue.length, max - primaryValue.length) : undefined}
            onCommit={commitRest}
          />
        </div>
      )}
      {controlled && restValue.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Вибрані інші теги">
          {rest
            .filter((t) => restValue.includes(t.id))
            .map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => toggle(t.id)}
                  aria-label={`Прибрати тег ${t.name}`}
                  title={t.name}
                  className="inline-flex h-8 max-w-full items-center gap-1.5 rounded-full border border-accent bg-accent-soft px-3 text-[13px] text-accent-ink interactive focus-visible:focus-ring"
                >
                  <span className="max-w-[16rem] truncate">{t.name}</span>
                  <X size={14} strokeWidth={1.75} aria-hidden="true" className="shrink-0" />
                </button>
              </li>
            ))}
        </ul>
      )}
      {atLimit && <p className="text-xs text-muted">{limitNote ?? `Досягнуто ліміт: ${max} тегів на картку`}</p>}
    </div>
  );
}
