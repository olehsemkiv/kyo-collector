import { pickGroupImage } from "@/lib/groups/my-groups";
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

export function memberPhotoMap(
  members: Pick<Member, "id" | "photo_path">[],
): Map<string, string | null> {
  return new Map(members.map((m) => [m.id, m.photo_path ?? null]));
}

/**
 * Зображення груп із рядків статистики: так само, як на плитках «Мої гурти»
 * (`pickGroupImage`; власні альбоми — з `album_id` рядків).
 */
export function groupImageMap(
  groups: Pick<Group, "id" | "kind">[],
  members: Pick<Member, "group_id" | "photo_path">[],
  albums: Album[],
  rows: Pick<AlbumStatRow, "group_id" | "album_id">[],
): Map<string, string | null> {
  const owned = new Set<string>();
  const present = new Set<string>();
  for (const r of rows) {
    present.add(r.group_id);
    if (r.album_id) owned.add(r.album_id);
  }
  const map = new Map<string, string | null>();
  for (const g of groups) {
    if (present.has(g.id)) map.set(g.id, pickGroupImage(g, members, albums, owned));
  }
  return map;
}
