import { createClient } from "@/lib/supabase/client";
import { captionPattern } from "@/lib/collection/query-helpers";
import type { PickedCard } from "@/lib/templates/editor-state";

/** Браузерні запити редактора до `catalog_cards` (RLS: читають усі з білого списку). */

export type CatalogRow = {
  id: string;
  caption: string;
  image_path: string;
  member_ids: string[];
  member_names: string | null;
  group_id: string;
  group_name: string;
  album_id: string | null;
  album_title: string | null;
};

const COLUMNS = "id, caption, image_path, member_ids, member_names, group_id, group_name, album_id, album_title";
const PAGE = 1000; // max-rows Supabase

export function toPicked(r: CatalogRow): PickedCard {
  return {
    id: r.id,
    caption: r.caption,
    image_path: r.image_path,
    member_ids: r.member_ids ?? [],
    member_names: r.member_names,
  };
}

/** Усі картки з альбомами гурту (посторінково по 1000). `null` — помилка. */
export async function fetchGroupAlbumCards(groupId: string): Promise<CatalogRow[] | null> {
  const supabase = createClient();
  const out: CatalogRow[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("catalog_cards")
      .select(COLUMNS)
      .eq("group_id", groupId)
      .not("album_id", "is", null)
      .order("id")
      .range(from, from + PAGE - 1)
      .returns<CatalogRow[]>();
    if (error) return null;
    out.push(...(data ?? []));
    if ((data ?? []).length < PAGE) return out;
  }
}

export async function fetchAlbumCards(albumId: string): Promise<CatalogRow[] | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("catalog_cards")
    .select(COLUMNS)
    .eq("album_id", albumId)
    .order("id")
    .limit(PAGE)
    .returns<CatalogRow[]>();
  return error ? null : (data ?? []);
}

export const SEARCH_LIMIT = 60;

export async function searchCatalogCards(f: {
  groupId: string;
  memberId: string;
  albumId: string;
  q: string;
}): Promise<CatalogRow[] | null> {
  const supabase = createClient();
  let query = supabase.from("catalog_cards").select(COLUMNS);
  if (f.groupId) query = query.eq("group_id", f.groupId);
  if (f.memberId) query = query.contains("member_ids", [f.memberId]);
  if (f.albumId) query = query.eq("album_id", f.albumId);
  const q = f.q.trim();
  if (q) query = query.ilike("caption", captionPattern(q));
  const { data, error } = await query
    .order("created_at", { ascending: false })
    .order("id")
    .limit(SEARCH_LIMIT)
    .returns<CatalogRow[]>();
  return error ? null : (data ?? []);
}
