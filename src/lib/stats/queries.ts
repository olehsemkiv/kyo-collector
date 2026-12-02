import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { AlbumStatRow, MemberStatRow } from "./slices";

const LIMIT = 1000;

export async function listAlbumStats(
  ownerId: string,
  groupId?: string,
): Promise<{ rows: AlbumStatRow[]; error: boolean }> {
  const supabase = await createClient();
  let query = supabase
    .from("collection_album_stats")
    .select("group_id, group_name, album_id, album_title, album_year, album_release_date, cards, copies")
    .eq("owner_id", ownerId);
  if (groupId) query = query.eq("group_id", groupId);
  const { data, error } = await query
    .order("group_id")
    .order("album_id", { nullsFirst: true })
    .limit(LIMIT)
    .returns<AlbumStatRow[]>();
  if (error) {
    console.error("listAlbumStats failed", error);
    return { rows: [], error: true };
  }
  if ((data ?? []).length >= LIMIT) {
    // Неповні дані дали б хибні підсумки: краще показати помилку.
    console.error("listAlbumStats: досягнуто ліміту рядків");
    return { rows: [], error: true };
  }
  return { rows: data ?? [], error: false };
}

export async function listMemberStats(
  ownerId: string,
  groupId: string,
): Promise<{ rows: MemberStatRow[]; error: boolean }> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("collection_member_stats")
    .select("group_id, member_id, member_name, cards, copies")
    .eq("owner_id", ownerId)
    .eq("group_id", groupId)
    .order("member_id", { nullsFirst: true })
    .limit(LIMIT)
    .returns<MemberStatRow[]>();
  if (error) {
    console.error("listMemberStats failed", error);
    return { rows: [], error: true };
  }
  if ((data ?? []).length >= LIMIT) {
    console.error("listMemberStats: досягнуто ліміту рядків");
    return { rows: [], error: true };
  }
  return { rows: data ?? [], error: false };
}
