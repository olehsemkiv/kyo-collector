import { albumYearLabel, compareAlbumsByRelease } from "@/lib/catalog/album-date";
import { isUuid } from "@/lib/catalog/validation";
import type { SelectOption, SelectSection } from "@/components/ui/select-menu-logic";
import type { Album, Group, GroupKind, Member } from "@/lib/types/catalog";

type FavGroup = { id: string; name: string; kind: GroupKind };

export type FavoriteMember = {
  id: string;
  name: string;
  photo_path: string | null;
  group: FavGroup | null;
};

export type FavoriteAlbum = {
  id: string;
  title: string;
  year: number | null;
  cover_path: string | null;
  group: FavGroup | null;
};

export type ProfileFavorites = {
  memberId: string | null;
  albumId: string | null;
  member: FavoriteMember | null;
  album: FavoriteAlbum | null;
};

export const EMPTY_FAVORITES: ProfileFavorites = {
  memberId: null,
  albumId: null,
  member: null,
  album: null,
};

/** «Wonyoung · IVE»; для соло-виконавця — лише ім'я. */
export function favoriteMemberLabel(m: Pick<FavoriteMember, "name" | "group">): string {
  if (!m.group || m.group.kind === "solo") return m.name;
  return `${m.name} · ${m.group.name}`;
}

/** «Love Dive · 2022»; без року — лише назва. */
export function favoriteAlbumLabel(a: Pick<FavoriteAlbum, "title" | "year">): string {
  const year = albumYearLabel(a);
  return year ? `${a.title} · ${year}` : a.title;
}

export type FavoriteOptions = {
  memberOptions: SelectOption[];
  memberSections: SelectSection[];
  albumOptions: SelectOption[];
  albumSections: SelectSection[];
};

/** Опції двох `SelectMenu`: секція = гурт (за назвою), всередині — за назвою (учасниці) / датою релізу (альбоми). */
export function buildFavoriteOptions(
  groups: Pick<Group, "id" | "name" | "kind">[],
  members: Pick<Member, "id" | "name" | "group_id" | "photo_path">[],
  albums: Pick<Album, "id" | "title" | "group_id" | "year" | "release_date" | "cover_path">[],
): FavoriteOptions {
  const sortedGroups = [...groups].sort(
    (a, b) => a.name.localeCompare(b.name, "uk") || (a.id < b.id ? -1 : 1),
  );
  const rank = new Map(sortedGroups.map((g, i) => [g.id, i]));
  const known = <T extends { group_id: string }>(x: T) => rank.has(x.group_id);

  const memberOptions: SelectOption[] = members
    .filter(known)
    .sort(
      (a, b) =>
        rank.get(a.group_id)! - rank.get(b.group_id)! ||
        a.name.localeCompare(b.name, "uk") ||
        (a.id < b.id ? -1 : 1),
    )
    .map((m) => ({
      value: m.id,
      label: m.name,
      section: m.group_id,
      thumb: { path: m.photo_path, shape: "round" as const },
    }));

  const albumOptions: SelectOption[] = albums
    .filter(known)
    .sort(
      (a, b) =>
        rank.get(a.group_id)! - rank.get(b.group_id)! ||
        compareAlbumsByRelease(
          { ...a, year: a.year ?? null, release_date: a.release_date ?? null },
          { ...b, year: b.year ?? null, release_date: b.release_date ?? null },
        ),
    )
    .map((a) => ({
      value: a.id,
      label: a.title,
      description: albumYearLabel(a),
      section: a.group_id,
      thumb: { path: a.cover_path, shape: "square" as const },
    }));

  const sectionsFor = (options: SelectOption[]): SelectSection[] => {
    const used = new Set(options.map((o) => o.section));
    return sortedGroups.filter((g) => used.has(g.id)).map((g) => ({ id: g.id, label: g.name }));
  };

  return {
    memberOptions,
    memberSections: sectionsFor(memberOptions),
    albumOptions,
    albumSections: sectionsFor(albumOptions),
  };
}

export type FavoritesInputResult =
  | { ok: true; data: { memberId: string | null; albumId: string | null } }
  | { ok: false; errors: { memberId?: string; albumId?: string } };

/** Порожньо -> null; uuid -> uuid; інше -> помилка поля. */
export function parseFavoritesInput(input: {
  favoriteMemberId: string;
  favoriteAlbumId: string;
}): FavoritesInputResult {
  const errors: { memberId?: string; albumId?: string } = {};
  const one = (raw: string, field: "memberId" | "albumId", msg: string): string | null => {
    const v = raw.trim();
    if (v === "") return null;
    if (!isUuid(v)) {
      errors[field] = msg;
      return null;
    }
    return v;
  };
  const memberId = one(input.favoriteMemberId, "memberId", "Некоректна учасниця");
  const albumId = one(input.favoriteAlbumId, "albumId", "Некоректний альбом");
  if (errors.memberId || errors.albumId) return { ok: false, errors };
  return { ok: true, data: { memberId, albumId } };
}
