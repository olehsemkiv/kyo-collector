import { compareAlbumsByRelease } from "@/lib/catalog/album-date";
import type { AlbumStatRow } from "@/lib/stats/slices";
import type { Album, Group, GroupKind, Member } from "@/lib/types/catalog";

export type GroupTile = {
  id: string;
  name: string;
  kind: GroupKind;
  /** Картки зі статусом «В наявності». */
  have: number;
  /** У колекції є лише «В дорозі». */
  onlyShipping: boolean;
  image_path: string | null;
};

/**
 * Зображення плитки: соло — фото учасниці; гурт — обкладинка найновішого альбому з колекції
 * власника, що має обкладинку, інакше найновіша обкладинка в каталозі, інакше null.
 */
export function pickGroupImage(
  group: Pick<Group, "id" | "kind">,
  members: Pick<Member, "group_id" | "photo_path">[],
  albums: Album[],
  ownedAlbumIds: ReadonlySet<string>,
): string | null {
  if (group.kind === "solo") {
    return members.find((m) => m.group_id === group.id && m.photo_path)?.photo_path ?? null;
  }
  const covered = albums
    .filter((a) => a.group_id === group.id && a.cover_path)
    .sort(compareAlbumsByRelease);
  const own = covered.find((a) => ownedAlbumIds.has(a.id));
  return (own ?? covered[0])?.cover_path ?? null;
}

/** have desc -> назва (uk) -> id; «Лише в дорозі» — в кінці. */
export function compareGroupTiles(a: GroupTile, b: GroupTile): number {
  if (a.onlyShipping !== b.onlyShipping) return a.onlyShipping ? 1 : -1;
  if (a.have !== b.have) return b.have - a.have;
  const byName = a.name.localeCompare(b.name, "uk");
  if (byName !== 0) return byName;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Плитки гуртів з фасетів колекції (have+shipping) і статистики (лише have). */
export function buildMyGroups(input: {
  facetGroups: { id: string; name: string }[];
  albumStats: Pick<AlbumStatRow, "group_id" | "album_id" | "cards">[];
  groups: Group[];
  members: Member[];
  albums: Album[];
}): GroupTile[] {
  const groupById = new Map(input.groups.map((g) => [g.id, g]));
  const have = new Map<string, number>();
  const ownedAlbums = new Set<string>();
  for (const r of input.albumStats) {
    have.set(r.group_id, (have.get(r.group_id) ?? 0) + r.cards);
    if (r.album_id) ownedAlbums.add(r.album_id);
  }
  const tiles: GroupTile[] = [];
  for (const f of input.facetGroups) {
    const g = groupById.get(f.id);
    if (!g) continue; // гонка: гурт зник між запитами
    const n = have.get(g.id) ?? 0;
    tiles.push({
      id: g.id,
      name: g.name,
      kind: g.kind,
      have: n,
      onlyShipping: n === 0,
      image_path: pickGroupImage(g, input.members, input.albums, ownedAlbums),
    });
  }
  return tiles.sort(compareGroupTiles);
}
