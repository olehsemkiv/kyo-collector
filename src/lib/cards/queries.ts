import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { sortMembers } from "@/lib/catalog/display";
import type { CardDetail } from "@/lib/types/card";

type DetailRow = Omit<CardDetail, "members" | "album" | "tags" | "created_by"> & {
  owner_id: string;
  card_tags: { tag: { id: string; name: string } | null }[];
  card_members: { member: { id: string; name: string } | null }[];
};

export const getCard = cache(async (id: string): Promise<CardDetail | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cards")
    .select(
      "id, owner_id, group_id, member_id, album_id, caption, image_path, created_at, updated_at, " +
        "group:groups(id, name, kind), " +
        "author:profiles!cards_owner_fkey(id, username, display_name, avatar_url), " +
        "card_tags(tag:tags(id, name)), " +
        "card_members(member:members(id, name))",
    )
    .eq("id", id)
    .maybeSingle<DetailRow>();
  // Збій БД — помилка (error.tsx з «Спробувати ще раз»), а не 404: інакше схоже, що картку видалено.
  if (error) {
    console.error("getCard failed", error);
    throw new Error("Не вдалося завантажити картку");
  }
  if (!data || !data.group || !data.author) return null;

  const [memberRes, albumRes] = await Promise.all([
    data.member_id
      ? supabase
          .from("members")
          .select("id, name")
          .eq("id", data.member_id)
          .maybeSingle<{ id: string; name: string }>()
      : Promise.resolve({ data: null }),
    data.album_id
      ? supabase
          .from("albums")
          .select("id, title, year, release_date")
          .eq("id", data.album_id)
          .maybeSingle<{
              id: string;
              title: string;
              year: number | null;
              release_date: string | null;
            }>()
      : Promise.resolve({ data: null }),
  ]);

  const { card_tags, card_members, owner_id, ...rest } = data;
  const unit = card_members
    .map((cm) => cm.member)
    .filter((m): m is { id: string; name: string } => !!m);
  const members = sortMembers([...(memberRes.data ? [memberRes.data] : []), ...unit]);
  const tags = card_tags
    .map((ct) => ct.tag)
    .filter((t): t is { id: string; name: string } => !!t)
    .sort((a, b) => a.name.localeCompare(b.name, "uk"));

  return { ...rest, created_by: owner_id, members, album: albumRes.data, tags };
});
