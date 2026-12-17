// Чиста логіка розділення тегів на «основні» (системні) й «решту» (поле «Інші теги…»).

export type SplittableTag = { id: string; name: string; is_system: boolean };

const byName = (a: { id: string; name: string }, b: { id: string; name: string }) =>
  a.name.localeCompare(b.name, "uk") || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** Основні = системні (POB, Альбом, Івент, Фансайн); обидві групи — за назвою (uk), потім id. Не мутує вхід. */
export function splitTags<T extends SplittableTag>(tags: readonly T[]): { primary: T[]; rest: T[] } {
  const primary = tags.filter((t) => t.is_system).sort(byName);
  const rest = tags.filter((t) => !t.is_system).sort(byName);
  return { primary, rest };
}

/** Теги, що у ФІЛЬТРАХ (колекція, каталог, сторінка гурту) видно чипами одразу — у цьому порядку. */
export const FILTER_PRIMARY_TAG_NAMES = ["Альбом", "POB", "Other"] as const;

/** Позиція в `FILTER_PRIMARY_TAG_NAMES` або -1. */
export const filterPrimaryRank = (name: string) =>
  FILTER_PRIMARY_TAG_NAMES.findIndex((n) => n.toLocaleLowerCase("uk") === name.trim().toLocaleLowerCase("uk"));

/** Чи тег — основний у фільтрах (за назвою, без урахування регістру). */
export function isFilterPrimaryTag(tag: { name: string }): boolean {
  return filterPrimaryRank(tag.name) >= 0;
}

/**
 * Як `splitTags`, але для фільтрів: основні — `FILTER_PRIMARY_TAG_NAMES` (у їхньому порядку),
 * решта (включно з системними Івент/Фансайн) — у «Інших тегах», за назвою. Не мутує вхід.
 */
export function splitFilterTags<T extends SplittableTag>(tags: readonly T[]): { primary: T[]; rest: T[] } {
  const primary = tags.filter(isFilterPrimaryTag).sort((a, b) => filterPrimaryRank(a.name) - filterPrimaryRank(b.name) || byName(a, b));
  const rest = tags.filter((t) => !isFilterPrimaryTag(t)).sort(byName);
  return { primary, rest };
}

/** Один вибір з двох частин поля: відмічені основні + вибрані з «Інших». Без дублікатів, порядок збережено. */
export function mergeTagSelection(primaryChecked: readonly string[], restSelected: readonly string[]): string[] {
  return [...new Set([...primaryChecked, ...restSelected])];
}

/** Вибрані id, що належать «решті» (не основним) — це значення `SelectMenu`. */
export function restSelection(selected: readonly string[], rest: readonly { id: string }[]): string[] {
  const ids = new Set(rest.map((t) => t.id));
  return selected.filter((id) => ids.has(id));
}

/** Вибрані id, що належать основним — відмічені чипи. */
export function primarySelection(selected: readonly string[], primary: readonly { id: string }[]): string[] {
  const ids = new Set(primary.map((t) => t.id));
  return selected.filter((id) => ids.has(id));
}
