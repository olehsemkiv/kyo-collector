import { groupImagePath } from "@/lib/groups/group-image";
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
  for (const r of input.albumStats) {
    have.set(r.group_id, (have.get(r.group_id) ?? 0) + r.cards);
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
      image_path: groupImagePath(g, input.members, input.albums),
    });
  }
  return tiles.sort(compareGroupTiles);
}
