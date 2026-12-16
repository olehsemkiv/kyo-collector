import type { GroupCard } from "@/lib/types/card";
import { MAX_TAG_FILTERS } from "@/lib/collection/params";

export type TagChip = { id: string; name: string; have: number; dimmed: boolean };

/** Порожній список — усі картки; інакше картки, що мають хоча б один із тегів («будь-який»). */
export function filterByTags(cards: GroupCard[], tagIds: readonly string[]): GroupCard[] {
  if (tagIds.length === 0) return cards;
  const wanted = new Set(tagIds);
  return cards.filter((c) => c.tag_ids.some((t) => wanted.has(t)));
}

/** Додає/прибирає тег; повертає відсортований масив (стабільні URL). Не мутує вхід. */
export function toggleTag(tagIds: readonly string[], id: string): string[] {
  if (tagIds.includes(id)) return tagIds.filter((t) => t !== id).sort();
  // Понад ліміт нових тегів не додаємо (URL усе одно обрізався б на парсингу).
  if (tagIds.length >= MAX_TAG_FILTERS) return [...tagIds].sort();
  return [...tagIds, id].sort();
}

/**
 * Чипи тегів: лише теги з карток гурту (`allCards`, відомі за `tags`). `have` рахується в `countCards`
 * (картки за учасницею й альбомом, без самих тегів); `dimmed` — тег там взагалі не трапляється
 * (ні have, ні shipping). Юніт-картка рахується один раз. Порядок: системні, назва (uk), id.
 */
export function buildTagChips(
  allCards: GroupCard[],
  countCards: GroupCard[],
  tags: readonly { id: string; name: string; is_system: boolean }[],
): TagChip[] {
  const stats = new Map<string, { have: number; shipping: number }>();
  for (const c of allCards) for (const t of c.tag_ids) if (!stats.has(t)) stats.set(t, { have: 0, shipping: 0 });
  for (const c of countCards) {
    for (const t of new Set(c.tag_ids)) {
      const s = stats.get(t);
      if (!s) continue;
      if (c.status === "have") s.have++;
      else if (c.status === "shipping") s.shipping++;
    }
  }
  return tags
    .filter((tag) => stats.has(tag.id))
    .map((tag) => {
      const s = stats.get(tag.id)!;
      return {
        chip: { id: tag.id, name: tag.name, have: s.have, dimmed: s.have === 0 && s.shipping === 0 },
        system: tag.is_system,
      };
    })
    .sort(
      (a, b) =>
        Number(b.system) - Number(a.system) ||
        a.chip.name.localeCompare(b.chip.name, "uk") ||
        a.chip.id.localeCompare(b.chip.id),
    )
    .map((r) => r.chip);
}
