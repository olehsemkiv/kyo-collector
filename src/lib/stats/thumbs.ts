import { groupImagePath } from "@/lib/groups/group-image";
import type { Album, Group, Member } from "@/lib/types/catalog";
import type { AlbumStatRow, StatItem } from "./slices";

/** Додає `imagePath` елементам `kind: "item"` за ключем; `none`/`other` не чіпає. Не мутує вхід. */
export function withImages(
  items: StatItem[],
  paths: ReadonlyMap<string, string | null>,
): StatItem[] {
  return items.map((i) => (i.kind === "item" ? { ...i, imagePath: paths.get(i.key) ?? null } : i));
}

export function albumCoverMap(albums: Pick<Album, "id" | "cover_path">[]): Map<string, string | null> {
  return new Map(albums.map((a) => [a.id, a.cover_path ?? null]));
}

/** Сирі кольори обкладинок (`albums.cover_color`) за id альбому; для `assignSliceColors`. */
export function albumColorMap(
  albums: Pick<Album, "id" | "cover_color">[],
): Map<string, string | null> {
  return new Map(albums.map((a) => [a.id, a.cover_color ?? null]));
}

export function memberPhotoMap(
  members: Pick<Member, "id" | "photo_path">[],
): Map<string, string | null> {
  return new Map(members.map((m) => [m.id, m.photo_path ?? null]));
}

/**
 * Зображення груп із рядків статистики: те саме правило, що й скрізь (`groupImagePath`:
 * фото гурту, інакше найновіший альбом). Лише групи, що є в рядках.
 */
export function groupImageMap(
  groups: Pick<Group, "id" | "kind" | "photo_path">[],
  members: Pick<Member, "group_id" | "photo_path">[],
  albums: Album[],
  rows: Pick<AlbumStatRow, "group_id">[],
): Map<string, string | null> {
  const present = new Set(rows.map((r) => r.group_id));
  const map = new Map<string, string | null>();
  for (const g of groups) {
    if (present.has(g.id)) map.set(g.id, groupImagePath(g, members, albums));
  }
  return map;
}
