import { isUuid } from "@/lib/catalog/validation";

export type SortColumn =
  | "created_at"
  | "caption"
  | "group_name"
  | "member_names"
  | "quantity"
  | "id";

export type SortKey = { column: SortColumn; ascending: boolean; nullsFirst?: boolean };

export function escapeLike(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}

export function captionPattern(q: string): string {
  return `%${escapeLike(q)}%`;
}

export function sortSpec(sort: "new" | "old" | "caption" | "group" | "qty"): SortKey[] {
  switch (sort) {
    case "old":
      return [
        { column: "created_at", ascending: true },
        { column: "id", ascending: true },
      ];
    case "caption":
      return [
        { column: "caption", ascending: true },
        { column: "created_at", ascending: false },
        { column: "id", ascending: false },
      ];
    case "group":
      return [
        { column: "group_name", ascending: true },
        { column: "member_names", ascending: true, nullsFirst: true },
        { column: "caption", ascending: true },
        { column: "id", ascending: true },
      ];
    case "qty":
      return [
        { column: "quantity", ascending: false },
        { column: "created_at", ascending: false },
        { column: "id", ascending: false },
      ];
    default:
      return [
        { column: "created_at", ascending: false },
        { column: "id", ascending: false },
      ];
  }
}

export function pageRange(page: number, size: number): { from: number; to: number } {
  return { from: (page - 1) * size, to: page * size - 1 };
}

export function totalPages(total: number, size: number): number {
  return Math.max(1, Math.ceil(total / size));
}

export function pluralCards(n: number): string {
  const m100 = n % 100;
  const m10 = n % 10;
  if (m100 >= 11 && m100 <= 14) return "карток";
  if (m10 === 1) return "картку";
  if (m10 >= 2 && m10 <= 4) return "картки";
  return "карток";
}

export type ScopeOp =
  | { op: "in"; column: "group_id" | "album_id"; values: string[] }
  /** Перетин масивів (`member_ids && {…}`): картка з будь-якою з учасниць, юніти включно. */
  | { op: "ov"; column: "member_ids"; values: string[] }
  | { op: "or"; expr: string };

/**
 * Операції фільтра за гуртами/учасницями/альбомами. Між типами AND; усередині типу OR.
 * Учасниці й альбоми уточнюють лише СВІЙ гурт: гурт без вибраних учасниць (альбомів) не звужується.
 *
 * Безпека: у `or`-рядок потрапляють лише uuid, що пройшли `isUuid` (нижній регістр);
 * жодного користувацького тексту.
 */
export function scopeFilters(
  f: { groupIds: string[]; memberIds: string[]; albumIds: string[]; noAlbumGroupIds?: string[] },
  memberGroup: ReadonlyMap<string, string>,
  albumGroup: ReadonlyMap<string, string>,
): ScopeOp[] {
  const ops: ScopeOp[] = [];
  const groups = uniqueUuids(f.groupIds);
  if (groups.length === 0) return ops;
  ops.push({ op: "in", column: "group_id", values: groups });
  const chosen = new Set(groups);

  const refine = (ids: string[], owner: ReadonlyMap<string, string>, column: "member_ids" | "album_id") => {
    const valid: string[] = [];
    const refined = new Set<string>();
    for (const id of uniqueUuids(ids)) {
      const g = owner.get(id);
      if (g === undefined || !isUuid(g) || !chosen.has(g.toLowerCase())) continue;
      valid.push(id);
      refined.add(g.toLowerCase());
    }
    if (valid.length === 0) return;
    const free = groups.filter((g) => !refined.has(g));
    if (column === "member_ids") {
      // Значення масиву містить коми й фігурні дужки: у or-виразі беремо в лапки (PostgREST).
      if (free.length === 0) ops.push({ op: "ov", column, values: valid });
      else ops.push({ op: "or", expr: `member_ids.ov."{${valid.join(",")}}",group_id.in.(${free.join(",")})` });
    } else if (free.length === 0) {
      ops.push({ op: "in", column, values: valid });
    } else {
      ops.push({ op: "or", expr: `${column}.in.(${valid.join(",")}),group_id.in.(${free.join(",")})` });
    }
  };
  refine(f.memberIds, memberGroup, "member_ids");
  refineAlbums(f.albumIds, f.noAlbumGroupIds ?? []);
  return ops;

  /** Альбоми й «Інше» (картки без альбому) уточнюють лише СВІЙ гурт; решта гуртів не звужується. */
  function refineAlbums(albumIds: string[], noAlbumIds: string[]) {
    const valid: string[] = [];
    const refined = new Set<string>();
    for (const id of uniqueUuids(albumIds)) {
      const g = albumGroup.get(id);
      if (g === undefined || !isUuid(g) || !chosen.has(g.toLowerCase())) continue;
      valid.push(id);
      refined.add(g.toLowerCase());
    }
    const none = uniqueUuids(noAlbumIds).filter((g) => chosen.has(g));
    for (const g of none) refined.add(g);
    if (valid.length === 0 && none.length === 0) return;
    const free = groups.filter((g) => !refined.has(g));
    if (none.length === 0) {
      if (free.length === 0) ops.push({ op: "in", column: "album_id", values: valid });
      else ops.push({ op: "or", expr: `album_id.in.(${valid.join(",")}),group_id.in.(${free.join(",")})` });
      return;
    }
    const parts: string[] = [];
    if (valid.length > 0) parts.push(`album_id.in.(${valid.join(",")})`);
    parts.push(`and(group_id.in.(${none.join(",")}),album_id.is.null)`);
    if (free.length > 0) parts.push(`group_id.in.(${free.join(",")})`);
    ops.push({ op: "or", expr: parts.join(",") });
  }
}

function uniqueUuids(ids: string[]): string[] {
  const out: string[] = [];
  for (const id of ids) {
    if (typeof id !== "string" || !isUuid(id)) continue;
    const l = id.toLowerCase();
    if (!out.includes(l)) out.push(l);
  }
  return out;
}
