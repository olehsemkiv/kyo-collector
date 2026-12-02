import "server-only";
import { cache } from "react";
import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { FriendRow } from "./list";

/**
 * Список користувачів з лічильниками. Викликається з layout, тож НІКОЛИ не кидає
 * (помилки layout не перехоплює (app)/error.tsx). Один запит на рендер.
 */
export const listFriends = cache(
  async (): Promise<{ items: FriendRow[]; error: boolean }> => {
    try {
      // Запит залежить від сесії (Supabase читає Date.now()): спершу динамічний доступ,
      // інакше Cache Components лається під час prerender.
      await connection();
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("profile_card_counts")
        .select("id, username, display_name, avatar_url, cards, copies")
        .limit(100)
        .returns<FriendRow[]>();
      if (error) {
        console.error("listFriends failed", error);
        return { items: [], error: true };
      }
      return { items: data ?? [], error: false };
    } catch (e) {
      // Сигнали Next (prerender/динамічний доступ) не можна ковтати.
      unstable_rethrow(e);
      console.error("listFriends threw", e);
      return { items: [], error: true };
    }
  },
);

/** Сума карток/копій групи по власниках (для перемикача на сторінці групи). */
export async function listGroupOwnerTotals(
  groupId: string,
): Promise<{ totals: Map<string, { cards: number; copies: number }>; error: boolean }> {
  await connection(); // див. listFriends: запит залежить від сесії
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("collection_album_stats")
    .select("owner_id, cards, copies")
    .eq("group_id", groupId)
    .limit(1000)
    .returns<{ owner_id: string; cards: number; copies: number }[]>();
  if (error) {
    console.error("listGroupOwnerTotals failed", error);
    return { totals: new Map(), error: true };
  }
  const totals = new Map<string, { cards: number; copies: number }>();
  for (const r of data ?? []) {
    const t = totals.get(r.owner_id) ?? { cards: 0, copies: 0 };
    t.cards += r.cards;
    t.copies += r.copies;
    totals.set(r.owner_id, t);
  }
  return { totals, error: false };
}
