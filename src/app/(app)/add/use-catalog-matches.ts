"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { GroupKind } from "@/lib/types/catalog";
import type { CollectionStatus } from "@/lib/collection/status";
import { CATALOG_MATCHES_LIMIT, matchFilters, matchesKey, splitTruncated } from "./catalog-matches-query";

export { CATALOG_MATCHES_LIMIT };

export type CatalogMatchRow = {
  id: string;
  caption: string;
  image_path: string;
  created_at: string;
  group_name: string;
  group_kind: GroupKind;
  member_ids: string[];
  member_names: string | null;
  album_title: string | null;
};

export type CatalogMatchesState = {
  state: "idle" | "loading" | "ready" | "error";
  rows: CatalogMatchRow[];
  /** Мої статуси карток зі списку. */
  mine: Record<string, CollectionStatus>;
  /** У каталозі є більше карток, ніж показано. */
  truncated: boolean;
  /** Запам'ятати статус щойно доданої картки (щоб бейдж не зник). */
  markAdded: (cardId: string, status: CollectionStatus) => void;
};

type Loaded = {
  key: string;
  rows: CatalogMatchRow[];
  mine: Record<string, CollectionStatus>;
  truncated: boolean;
  error: boolean;
};

// Вибір зі списків — дискретні дії, довгий debounce не потрібен (назва картки в запит не входить).
const DEBOUNCE_MS = 100;

/**
 * Картки каталогу для панелі «Уже є в каталозі». Фільтр поступовий: гурт обов'язковий, учасниця й альбом
 * звужують вибірку, лише коли вибрані (порожнє значення = не фільтрувати). Запит з debounce і скасуванням
 * при зміні фільтра. Помилка — окремий стан (підказка не критична).
 */
export function useCatalogMatches({
  userId,
  groupId,
  memberIds,
  albumId,
}: {
  userId: string;
  groupId: string;
  /** Вибрані учасниці: порожньо — не фільтрувати; 1 — її картки й юніти; 2+ — картки з усіма вибраними. */
  memberIds: readonly string[];
  albumId: string;
}): CatalogMatchesState {
  const key = matchesKey(groupId, memberIds, albumId);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [prevKey, setPrevKey] = useState(key);
  // Зміна ключа скидає результат: повернення до попереднього ключа не показує застарілий `mine`.
  if (prevKey !== key) {
    setPrevKey(key);
    setLoaded(null);
  }

  useEffect(() => {
    if (!key) return;
    // Параметри беремо з ключа (він кодує гурт, учасниць і альбом): масив memberIds кожного рендеру новий.
    const [keyGroup, keyMembers, keyAlbum] = key.split("|");
    const keyMemberIds = keyMembers ? keyMembers.split(",") : [];
    let cancelled = false;
    const timer = setTimeout(async () => {
      const done = (l: Omit<Loaded, "key">) => {
        if (!cancelled) setLoaded({ key, ...l });
      };
      try {
        const supabase = createClient();
        let q = supabase
          .from("catalog_cards")
          .select("id, caption, image_path, created_at, group_name, group_kind, member_ids, member_names, album_title");
        for (const f of matchFilters(keyGroup, keyMemberIds, keyAlbum)) {
          q = f.op === "cs" ? q.contains(f.column, f.values) : q.eq(f.column, f.value);
        }
        const { data, error } = await q
          .order("created_at", { ascending: false })
          .limit(CATALOG_MATCHES_LIMIT + 1)
          .returns<CatalogMatchRow[]>();
        if (error) return done({ rows: [], mine: {}, truncated: false, error: true });
        const all = data ?? [];
        const { rows, truncated } = splitTruncated(all);
        const mine: Record<string, CollectionStatus> = {};
        if (rows.length > 0) {
          const res = await supabase
            .from("collection_items")
            .select("card_id, status")
            .eq("user_id", userId)
            .in("card_id", rows.map((r) => r.id))
            .returns<{ card_id: string; status: CollectionStatus }[]>();
          // Без знання власних статусів «+» показувати не можна (картка може вже бути в колекції).
          if (res.error) return done({ rows: [], mine: {}, truncated: false, error: true });
          for (const r of res.data ?? []) mine[r.card_id] = r.status;
        }
        done({ rows, mine, truncated, error: false });
      } catch {
        done({ rows: [], mine: {}, truncated: false, error: true });
      }
    }, DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [key, userId]);

  const markAdded = useCallback((cardId: string, status: CollectionStatus) => {
    setLoaded((prev) => (prev ? { ...prev, mine: { ...prev.mine, [cardId]: status } } : prev));
  }, []);

  if (!key) return { state: "idle", rows: [], mine: {}, truncated: false, markAdded };
  if (!loaded || loaded.key !== key) return { state: "loading", rows: [], mine: {}, truncated: false, markAdded };
  return {
    state: loaded.error ? "error" : "ready",
    rows: loaded.rows,
    mine: loaded.mine,
    truncated: loaded.truncated,
    markAdded,
  };
}
