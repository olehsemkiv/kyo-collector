import { NO_ALBUM_LABEL } from "@/lib/catalog/display";
import { albumYearLabel, compareAlbumsByRelease } from "@/lib/catalog/album-date";
import { groupImagePath } from "@/lib/groups/group-image";
import { albumCoverMap, memberPhotoMap } from "@/lib/stats/thumbs";
import type { Album, Group, GroupKind, Member } from "@/lib/types/catalog";

export type GroupOption = { value: string; label: string; kind: GroupKind; imagePath: string | null };
export type MemberOption = { value: string; label: string; groupId: string; imagePath: string | null };
export type AlbumOption = {
  value: string;
  label: string;
  /** Рік або порожньо. */
  description: string;
  groupId: string;
  imagePath: string | null;
  /** `none` — «Інше» (картки без альбому); `value` = `none:<groupId>`. */
  kind?: "none";
};

export type FilterOptions = {
  groups: GroupOption[];
  members: MemberOption[];
  albums: AlbumOption[];
};

type FacetsInput = {
  groups: { id: string; name: string }[];
  members: { id: string; name: string; group_id: string }[];
  albums: { id: string; title: string; group_id: string; year: number | null; release_date: string | null }[];
};

/**
 * Опції фільтрів з фасетів + кешованих каталожних списків (шляхи до зображень).
 * Зображення гурту — єдине правило сайту (`groupImagePath`): фото гурту або найновіший альбом.
 * Учасниць соло-виконавців не повертаємо: їх покриває вибір самого виконавця.
 */
export function buildFilterOptions(input: {
  facets: FacetsInput;
  groups: Group[];
  members: Member[];
  albums: Album[];
}): FilterOptions {
  const { facets, groups, members, albums } = input;
  const kindOf = new Map(groups.map((g) => [g.id, g.kind]));
  const photos = memberPhotoMap(members);
  const covers = albumCoverMap(albums);

  return {
    groups: facets.groups.map((f) => {
      const g = groups.find((x) => x.id === f.id);
      return {
        value: f.id,
        label: f.name,
        kind: g?.kind ?? "group",
        imagePath: g ? groupImagePath(g, members, albums) : null,
      };
    }),
    members: [...facets.members]
      .filter((m) => kindOf.get(m.group_id) !== "solo")
      .sort((a, b) => a.name.localeCompare(b.name, "uk") || (a.id < b.id ? -1 : 1))
      .map((m) => ({
        value: m.id,
        label: m.name,
        groupId: m.group_id,
        imagePath: photos.get(m.id) ?? null,
      })),
    albums: noneOptions(facets.groups).concat(
      [...facets.albums].sort(compareAlbumsByRelease).map((a) => ({
        value: a.id,
        label: a.title,
        description: albumYearLabel(a),
        groupId: a.group_id,
        imagePath: covers.get(a.id) ?? null,
      })),
    ),
  };
}

/** «Інше» першою в секції кожного гурту (без фасети: показуємо завжди; порожній результат — звичайний порожній стан). */
function noneOptions(groups: { id: string }[]): AlbumOption[] {
  return groups.map((g) => ({
    value: `none:${g.id}`,
    label: NO_ALBUM_LABEL,
    description: "без альбому",
    groupId: g.id,
    imagePath: null,
    kind: "none" as const,
  }));
}
