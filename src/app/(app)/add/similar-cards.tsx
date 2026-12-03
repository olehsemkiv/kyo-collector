"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CardImage } from "@/components/card-image";
import { AddToCollection } from "@/components/collection/add-to-collection";
import { StatusBadge } from "@/components/collection/status-badge";
import { createClient } from "@/lib/supabase/client";
import { rankSimilarCards } from "@/lib/catalog/similar";
import { cardSubtitle } from "@/lib/catalog/display";
import type { GroupKind } from "@/lib/types/catalog";
import type { CollectionStatus } from "@/lib/collection/status";

type Row = {
  id: string;
  caption: string;
  image_path: string;
  created_at: string;
  group_name: string;
  group_kind: GroupKind;
  member_name: string | null;
  album_title: string | null;
};

type Loaded = { key: string; rows: Row[]; mine: Record<string, CollectionStatus> };

const DEBOUNCE_MS = 400;

/**
 * М'яке попередження про дублікати: картки того самого гурту + учасниці + альбому.
 * Це лише підказка: помилки запиту мовчки ігноруються.
 */
export function SimilarCards({
  userId,
  groupId,
  memberId,
  albumId,
  caption,
}: {
  userId: string;
  groupId: string;
  memberId: string;
  albumId: string;
  caption: string;
}) {
  const key = groupId ? `${groupId}|${memberId}|${albumId}` : "";
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const supabase = createClient();
        let q = supabase
          .from("catalog_cards")
          .select("id, caption, image_path, created_at, group_name, group_kind, member_name, album_title")
          .eq("group_id", groupId);
        q = memberId ? q.eq("member_id", memberId) : q.is("member_id", null);
        q = albumId ? q.eq("album_id", albumId) : q.is("album_id", null);
        const { data, error } = await q
          .order("created_at", { ascending: false })
          .limit(50)
          .returns<Row[]>();
        if (error || cancelled) return;
        const rows = data ?? [];
        const mine: Record<string, CollectionStatus> = {};
        if (rows.length > 0) {
          const res = await supabase
            .from("collection_items")
            .select("card_id, status")
            .eq("user_id", userId)
            .in("card_id", rows.map((r) => r.id))
            .returns<{ card_id: string; status: CollectionStatus }[]>();
          for (const r of res.data ?? []) mine[r.card_id] = r.status;
        }
        if (!cancelled) setLoaded({ key, rows, mine });
      } catch {
        // підказка не критична
      }
    }, DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [key, groupId, memberId, albumId, userId]);

  const ranked = useMemo(
    () => (loaded && loaded.key === key ? rankSimilarCards(loaded.rows, caption) : null),
    [loaded, key, caption],
  );

  if (!ranked || !loaded) return null;
  const all = [
    ...ranked.exact.map((c) => ({ c, exact: true })),
    ...ranked.similar.map((c) => ({ c, exact: false })),
  ];
  if (all.length === 0) return null;

  return (
    <section className="space-y-3 rounded-tile border border-warning/40 bg-warning-soft p-4">
      <div>
        <h2 className="text-sm font-semibold text-warning-ink">Схожі картки вже є в каталозі</h2>
        <p className="text-xs text-warning-ink">
          Перевірте, чи це не та сама картка. Якщо так, додайте її собі замість створення нової.
        </p>
      </div>
      <p role="status" className="sr-only">
        Знайдено {all.length} схожих карток
      </p>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {all.map(({ c, exact }) => {
          const status = loaded.mine[c.id];
          return (
            <li
              key={c.id}
              className={`flex gap-3 rounded-tile p-2 ${
                exact ? "bg-surface ring-2 ring-warning" : "bg-surface"
              }`}
            >
              <div className="w-20 shrink-0">
                <CardImage path={c.image_path} alt={c.caption} sizes="80px" fit="cover" />
              </div>
              <div className="min-w-0 space-y-1">
                <Link
                  href={`/cards/${c.id}`}
                  target="_blank"
                  rel="noopener"
                  className="block truncate rounded-control text-sm font-medium text-fg interactive hover:underline focus-visible:focus-ring"
                >
                  {c.caption}
                </Link>
                <p className="truncate text-xs text-muted">
                  {cardSubtitle({
                    groupName: c.group_name,
                    memberName: c.member_name,
                    albumTitle: c.album_title,
                    groupKind: c.group_kind,
                  })}
                </p>
                {exact && (
                  <p className="text-xs font-medium text-warning-ink">
                    Ймовірно, це та сама картка
                  </p>
                )}
                {status ? (
                  <p className="text-xs text-muted">
                    У вашій колекції <StatusBadge status={status} always />
                  </p>
                ) : (
                  <AddToCollection cardId={c.id} caption={c.caption} compact />
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
