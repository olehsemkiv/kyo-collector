import "server-only";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { CollectionItem } from "@/lib/types/card";
import type { CollectionStatus } from "./status";

export type CardHolder = {
  user_id: string;
  status: CollectionStatus;
  quantity: number;
  user: { id: string; username: string; display_name: string; avatar_url: string | null };
};

/**
 * Хто має картку в колекції + мій запис (один запит). Чужі нотатки на сервері відкидаються.
 * Спершу ті, хто має в наявності.
 */
export async function listCardHolders(
  cardId: string,
  viewerId: string,
): Promise<{ holders: CardHolder[]; myItem: CollectionItem | null }> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("collection_items")
    .select(
      "user_id, status, quantity, note, featured_at, added_at, updated_at, " +
        "user:profiles!collection_items_user_fkey(id, username, display_name, avatar_url)",
    )
    .eq("card_id", cardId)
    .order("added_at", { ascending: true })
    .returns<(CardHolder & { note: string | null; featured_at: string | null; added_at: string; updated_at: string })[]>();
  if (error) {
    console.error("listCardHolders failed", error);
    return { holders: [], myItem: null };
  }
  const rank = (s: CollectionStatus) => (s === "have" ? 0 : s === "shipping" ? 1 : 2);
  const rows = (data ?? []).filter((h) => h.user);
  const mine = rows.find((h) => h.user_id === viewerId);
  const myItem: CollectionItem | null = mine
    ? {
        user_id: mine.user_id,
        card_id: cardId,
        status: mine.status,
        quantity: mine.quantity,
        note: mine.note,
        featured_at: mine.featured_at,
        added_at: mine.added_at,
        updated_at: mine.updated_at,
      }
    : null;
  const holders = rows
    .sort((a, b) => rank(a.status) - rank(b.status))
    .map(({ user_id, status, quantity, user }) => ({ user_id, status, quantity, user }));
  return { holders, myItem };
}

/** Мої статуси для набору карток (для каталогу в C2). */
export async function listMyStatuses(
  userId: string,
  cardIds: string[],
): Promise<Map<string, CollectionStatus>> {
  await connection();
  const map = new Map<string, CollectionStatus>();
  if (cardIds.length === 0) return map;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("collection_items")
    .select("card_id, status")
    .eq("user_id", userId)
    .in("card_id", cardIds)
    .returns<{ card_id: string; status: CollectionStatus }[]>();
  if (error) console.error("listMyStatuses failed", error);
  for (const r of data ?? []) map.set(r.card_id, r.status);
  return map;
}
