// Чиста логіка запиту панелі «Уже є в каталозі» (без React і Supabase) — покривається Vitest.

export const CATALOG_MATCHES_LIMIT = 60;

export type MatchFilter =
  | { op: "eq"; column: "group_id" | "album_id"; value: string }
  /** `member_ids @> {…}`: картка містить УСІХ перелічених учасниць (одна — її одиночні картки й юніти з нею). */
  | { op: "cs"; column: "member_ids"; values: string[] };

/** Унікальні id учасниць у стабільному порядку (для ключа запиту). */
function normalizeIds(ids: readonly string[]): string[] {
  return [...new Set(ids.filter(Boolean))].sort();
}

/**
 * Поступовий фільтр: гурт обов'язковий, учасниці й альбом звужують, лише коли вибрані (порожнє = не фільтрувати).
 * Одна учасниця — її одиночні картки й юніти з нею; юніт (2+) — картки, де є всі вибрані учасниці.
 */
export function matchFilters(groupId: string, memberIds: readonly string[], albumId: string): MatchFilter[] {
  if (!groupId) return [];
  const f: MatchFilter[] = [{ op: "eq", column: "group_id", value: groupId }];
  const members = normalizeIds(memberIds);
  if (members.length > 0) f.push({ op: "cs", column: "member_ids", values: members });
  if (albumId) f.push({ op: "eq", column: "album_id", value: albumId });
  return f;
}

/** Ключ запиту; порожній, поки гурт не обрано. */
export function matchesKey(groupId: string, memberIds: readonly string[], albumId: string): string {
  return groupId ? `${groupId}|${normalizeIds(memberIds).join(",")}|${albumId}` : "";
}

/** Запит бере LIMIT + 1 рядків: зайвий означає, що в каталозі є більше. */
export function splitTruncated<T>(all: T[], limit = CATALOG_MATCHES_LIMIT): { rows: T[]; truncated: boolean } {
  const truncated = all.length > limit;
  return { rows: truncated ? all.slice(0, limit) : all, truncated };
}
