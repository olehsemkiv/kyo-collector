import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { CardDetail, CardListItem } from "@/lib/types/card";

export const CARDS_LIMIT = 200;

type ListRow = {
  id: string;
  caption: string;
  image_path: string;
  quantity: number;
  created_at: string;
  member_id: string | null;
  group: { id: string; name: string } | null;
};

export const listMyCards = cache(async (userId: string): Promise<CardListItem[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cards")
    .select("id, caption, image_path, quantity, created_at, member_id, group:groups(id, name)")
    .eq("owner_id", userId)
    .order("created_at", { ascending: false })
    .limit(CARDS_LIMIT)
    .returns<ListRow[]>();
  if (error) console.error("listMyCards failed", error);
  const rows = data ?? [];

  // Учасниць беремо окремим запитом (складений FK не вживаємо в embed).
  const memberIds = [...new Set(rows.map((r) => r.member_id).filter((x): x is string => !!x))];
  const members = new Map<string, { id: string; name: string }>();
  if (memberIds.length > 0) {
    const res = await supabase
      .from("members")
      .select("id, name")
      .in("id", memberIds)
      .returns<{ id: string; name: string }[]>();
    if (res.error) console.error("listMyCards members failed", res.error);
    for (const m of res.data ?? []) members.set(m.id, m);
  }

  return rows
    .filter((r) => r.group)
    .map((r) => ({
      id: r.id,
      caption: r.caption,
      image_path: r.image_path,
      quantity: r.quantity,
      created_at: r.created_at,
      group: r.group!,
      member: r.member_id ? (members.get(r.member_id) ?? null) : null,
    }));
});

type DetailRow = Omit<CardDetail, "member" | "album" | "tags"> & {
  card_tags: { tag: { id: string; name: string } | null }[];
};

export const getCard = cache(async (id: string): Promise<CardDetail | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cards")
    .select(
      "id, owner_id, group_id, member_id, album_id, caption, image_path, quantity, note, created_at, updated_at, " +
        "group:groups(id, name), " +
        "owner:profiles!cards_owner_fkey(id, username, display_name), " +
        "card_tags(tag:tags(id, name))",
    )
    .eq("id", id)
    .maybeSingle<DetailRow>();
  if (error) console.error("getCard failed", error);
  if (!data || !data.group || !data.owner) return null;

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
          .select("id, title, year")
          .eq("id", data.album_id)
          .maybeSingle<{ id: string; title: string; year: number | null }>()
      : Promise.resolve({ data: null }),
  ]);

  const { card_tags, ...rest } = data;
  const tags = card_tags
    .map((ct) => ct.tag)
    .filter((t): t is { id: string; name: string } => !!t)
    .sort((a, b) => a.name.localeCompare(b.name, "uk"));

  return { ...rest, member: memberRes.data, album: albumRes.data, tags };
});
