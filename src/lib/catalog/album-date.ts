export type AlbumDateInfo = { year: number | null; release_date?: string | null };

/** Лише рік (або порожній рядок): повна дата релізу в інтерфейсі не показується. */
export function albumYearLabel(a: { year: number | null }): string {
  return a.year != null ? String(a.year) : "";
}

/**
 * Рік desc (без року в кінці) -> дата релізу desc (без дати в кінці року) -> назва (uk) -> id.
 * ISO-рядки YYYY-MM-DD порівнюються лексикографічно.
 */
export function compareAlbumsByRelease(
  a: AlbumDateInfo & { title: string; id: string },
  b: AlbumDateInfo & { title: string; id: string },
): number {
  if (a.year !== b.year) {
    if (a.year === null) return 1;
    if (b.year === null) return -1;
    return b.year - a.year;
  }
  const ad = a.release_date ?? null;
  const bd = b.release_date ?? null;
  if (ad !== bd) {
    if (ad === null) return 1;
    if (bd === null) return -1;
    return ad < bd ? 1 : -1;
  }
  const byTitle = a.title.localeCompare(b.title, "uk");
  if (byTitle !== 0) return byTitle;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}
