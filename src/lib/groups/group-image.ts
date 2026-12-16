import type { Album, Group, Member } from "@/lib/types/catalog";

type CoverAlbum = Pick<Album, "id" | "cover_path" | "release_date" | "created_at">;

const str = (v: string | null | undefined) => v ?? null;

/**
 * Найновіший альбом з обкладинкою: `release_date desc nulls last`, потім `created_at desc`, потім `id`.
 * Повертає шлях обкладинки або null. Не мутує вхід.
 */
export function newestCover(albums: readonly CoverAlbum[]): string | null {
  const covered = albums.filter((a) => a.cover_path);
  covered.sort((a, b) => {
    const ra = str(a.release_date);
    const rb = str(b.release_date);
    if (ra !== rb) {
      if (ra === null) return 1;
      if (rb === null) return -1;
      return ra < rb ? 1 : -1;
    }
    const ca = str(a.created_at);
    const cb = str(b.created_at);
    if (ca !== cb) {
      if (ca === null) return 1;
      if (cb === null) return -1;
      return ca < cb ? 1 : -1;
    }
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
  return covered[0]?.cover_path ?? null;
}

/**
 * Єдине правило фото гурту для всього сайту: соло — фото учасниці; гурт — власне фото гурту
 * (`photo_path`), інакше обкладинка найновішого альбому, інакше null. Альбоми й учасниці інших гуртів ігноруються.
 */
export function groupImagePath(
  group: Pick<Group, "id" | "kind" | "photo_path">,
  members: readonly Pick<Member, "group_id" | "photo_path">[],
  albums: readonly (CoverAlbum & Pick<Album, "group_id">)[],
): string | null {
  if (group.kind === "solo") {
    return members.find((m) => m.group_id === group.id && m.photo_path)?.photo_path ?? null;
  }
  if (group.photo_path) return group.photo_path;
  return newestCover(albums.filter((a) => a.group_id === group.id));
}
