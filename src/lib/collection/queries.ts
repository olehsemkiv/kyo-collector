import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { CardListItem, GroupCard } from "@/lib/types/card";
import type { GroupKind } from "@/lib/types/catalog";
import { COLLECTION_PAGE_SIZE, type CollectionFilters, type OwnerMaps } from "./params";
import { compareAlbumsByRelease } from "@/lib/catalog/album-date";
import { parseMembers } from "./members";
import { captionPattern, pageRange, scopeFilters, sortSpec } from "./query-helpers";
import { SHOWCASE_LIMIT } from "./showcase";
import { COUNTED_STATUSES, OWNED_STATUSES, statusFilterValues, type CollectionStatus, type StatusFilter } from "./status";

type CollectionRow = {
  id: string;
  caption: string;
  image_path: string;
  /** Лише в колекції; у каталозі (view catalog_cards) цих колонок немає. */
  quantity?: number;
  created_at: string;
  status?: CollectionStatus;
  group_id: string;
  group_name: string;
  group_kind: GroupKind;
  member_id: string | null;
  member_name: string | null;
  /** jsonb [{id, name}] за алфавітом (view); [] — уся група. */
  members?: unknown;
  album_title: string | null;
  album_id?: string | null;
  tag_ids?: unknown;
  featured_at?: string | null;
};

const COLUMNS =
  "id, caption, image_path, quantity, created_at, status, group_id, group_name, group_kind, member_id, member_name, member_ids, members, member_names, album_title, featured_at";
const CATALOG_COLUMNS =
  "id, caption, image_path, created_at, group_id, group_name, group_kind, member_id, member_name, member_ids, members, member_names, album_title";

/** Де шукаємо: колекція власника (view collection_cards) чи увесь каталог (catalog_cards). */
export type ListScope = { kind: "collection"; ownerId: string } | { kind: "catalog" };

// Спільний для основного й count-запиту, щоб вони не розходились.
// Generic над PostgREST-білдером дає TS2589 (надто глибока інстанціація), тому один вузький any.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function applyFilters<T extends { eq: any; in: any; or: any; overlaps: any; ilike: any; gt: any }>(
  query: T,
  scope: ListScope,
  f: CollectionFilters,
  maps: OwnerMaps,
): T {
  let q = query;
  if (scope.kind === "collection") {
    q = q.eq("owner_id", scope.ownerId).in("status", statusFilterValues(f.status));
  }
  // Кожен .or() — окремий параметр or=, PostgREST поєднує їх через AND.
  for (const op of scopeFilters(f, maps.memberGroup, maps.albumGroup)) {
    if (op.op === "in") q = q.in(op.column, op.values);
    else if (op.op === "ov") q = q.overlaps(op.column, op.values);
    else q = q.or(op.expr);
  }
  if (f.tagIds.length > 0) q = q.overlaps("tag_ids", f.tagIds);
  if (f.q) q = q.ilike("caption", captionPattern(f.q));
  if (f.dup && scope.kind === "collection") q = q.gt("quantity", 1);
  return q;
}

function toCardListItem(r: CollectionRow): CardListItem {
  return {
    id: r.id,
    caption: r.caption,
    image_path: r.image_path,
    quantity: r.quantity ?? 1,
    created_at: r.created_at,
    status: r.status ?? null,
    group: { id: r.group_id, name: r.group_name, kind: r.group_kind },
    members: parseMembers(r.members),
    album_title: r.album_title,
    featured: r.featured_at != null,
  };
}

export type CollectionPage = {
  items: CardListItem[];
  total: number;
  outOfRange: boolean;
  error: boolean;
};

export async function listCollection(
  ownerId: string,
  f: CollectionFilters,
  maps: OwnerMaps = EMPTY_MAPS,
): Promise<CollectionPage> {
  return listPage({ kind: "collection", ownerId }, f, maps);
}

const EMPTY_MAPS: OwnerMaps = { memberGroup: new Map(), albumGroup: new Map() };

/** Усі картки спільного каталогу (без статусів і кількостей). */
export async function listCatalog(
  f: CollectionFilters,
  maps: OwnerMaps = EMPTY_MAPS,
): Promise<CollectionPage> {
  return listPage({ kind: "catalog" }, f, maps);
}

async function listPage(scope: ListScope, f: CollectionFilters, maps: OwnerMaps): Promise<CollectionPage> {
  const table = scope.kind === "collection" ? "collection_cards" : "catalog_cards";
  const columns: string = scope.kind === "collection" ? COLUMNS : CATALOG_COLUMNS;
  const supabase = await createClient();
  let query = applyFilters(supabase.from(table).select(columns, { count: "exact" }), scope, f, maps);
  for (const k of sortSpec(f.sort)) {
    query = query.order(k.column, { ascending: k.ascending, nullsFirst: k.nullsFirst });
  }
  const { from, to } = pageRange(f.page, COLLECTION_PAGE_SIZE);
  const { data, error, count } = await query.range(from, to).returns<CollectionRow[]>();

  if (error && error.code !== "PGRST103") {
    console.error("listPage failed", error);
    return { items: [], total: 0, outOfRange: false, error: true };
  }

  if (error || ((data ?? []).length === 0 && (count ?? 0) > 0)) {
    // Сторінка за межами діапазону: рахуємо total окремо.
    const head = await applyFilters(
      supabase.from(table).select("id", { count: "exact", head: true }),
      scope,
      f,
      maps,
    );
    if (head.error) {
      console.error("listPage count failed", head.error);
      return { items: [], total: 0, outOfRange: false, error: true };
    }
    const total = head.count ?? 0;
    return { items: [], total, outOfRange: total > 0, error: false };
  }

  const items = (data ?? []).map(toCardListItem);
  return { items, total: count ?? 0, outOfRange: false, error: false };
}

/** Найновіші картки власника в наявності (за моментом потрапляння в колекцію). */
export async function listRecentCards(
  ownerId: string,
  limit = 12,
): Promise<{ items: CardListItem[]; error: boolean }> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("collection_cards")
    .select(COLUMNS)
    .eq("owner_id", ownerId)
    .in("status", [...COUNTED_STATUSES])
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit)
    .returns<CollectionRow[]>();
  if (error) {
    console.error("listRecentCards failed", error);
    return { items: [], error: true };
  }
  return { items: (data ?? []).map(toCardListItem), error: false };
}

/** Вітрина власника: картки «В наявності» із зірочкою, найновіше відмічені першими. */
export async function listShowcaseCards(
  ownerId: string,
): Promise<{ items: CardListItem[]; error: boolean }> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("collection_cards")
    .select(COLUMNS)
    .eq("owner_id", ownerId)
    .eq("status", "have")
    .not("featured_at", "is", null)
    .order("featured_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(SHOWCASE_LIMIT)
    .returns<CollectionRow[]>();
  if (error) {
    console.error("listShowcaseCards failed", error);
    return { items: [], error: true };
  }
  return { items: (data ?? []).map(toCardListItem), error: false };
}

export const GROUP_CARDS_LIMIT = 1000;

/** Усі картки гурту в колекції власника (have + shipping), без пагінації: для групування за альбомами. */
export async function listGroupCollectionCards(
  ownerId: string,
  groupId: string,
): Promise<{ items: GroupCard[]; truncated: boolean; error: boolean }> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("collection_cards")
    .select(`${COLUMNS}, album_id, tag_ids`)
    .eq("owner_id", ownerId)
    .eq("group_id", groupId)
    .in("status", [...OWNED_STATUSES])
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(GROUP_CARDS_LIMIT)
    .returns<CollectionRow[]>();
  if (error) {
    console.error("listGroupCollectionCards failed", error);
    return { items: [], truncated: false, error: true };
  }
  const rows = data ?? [];
  return {
    items: rows.map((r) => ({
      ...toCardListItem(r),
      album_id: r.album_id ?? null,
      tag_ids: Array.isArray(r.tag_ids)
        ? r.tag_ids.filter((t): t is string => typeof t === "string")
        : [],
    })),
    truncated: rows.length >= GROUP_CARDS_LIMIT,
    error: false,
  };
}

export type FacetGroup = { id: string; name: string };
export type FacetMember = { id: string; name: string; group_id: string };
export type FacetAlbum = {
  id: string;
  group_id: string;
  title: string;
  year: number | null;
  release_date: string | null;
};

type FacetRow = {
  kind: "group" | "member" | "album";
  status?: string;
  group_id: string;
  item_id: string;
  name: string;
  year: number | null;
  release_date: string | null;
};

/** Рядок на (елемент, статус): лишаємо перше входження кожного (порядок за name зберігається). */
function dedupeFacets(rows: FacetRow[]): FacetRow[] {
  const seen = new Set<string>();
  return rows.filter((r) => {
    const key = `${r.kind}:${r.item_id}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Групи, учасниці й альбоми (усіх гуртів), які реально є в картках власника з обраним табом. */
export async function listCollectionFacets(
  ownerId: string,
  status: StatusFilter = "owned",
): Promise<Facets> {
  return listFacets({ kind: "collection", ownerId }, status);
}

/** Лише гурти власника (без учасниць/альбомів): для плиток «Мої гурти». */
export async function listCollectionFacetGroups(
  ownerId: string,
  status: StatusFilter = "owned",
): Promise<Facets> {
  return listFacets({ kind: "collection", ownerId }, status, true);
}

/** Групи, учасниці й альбоми, які є в каталозі. */
export async function listCatalogFacets(): Promise<Facets> {
  return listFacets({ kind: "catalog" }, "owned");
}

export type Facets = {
  groups: FacetGroup[];
  members: FacetMember[];
  albums: FacetAlbum[];
  error: boolean;
};

const FACET_PAGE = 1000; // ліміт рядків PostgREST за запит

async function listFacets(
  scope: ListScope,
  status: StatusFilter,
  groupsOnly = false,
): Promise<Facets> {
  const supabase = await createClient();
  const statuses = statusFilterValues(status);
  const table = scope.kind === "collection" ? "collection_facets" : "catalog_facets";
  const base = () => {
    const q = supabase.from(table).select("kind, group_id, item_id, name, year, release_date");
    return scope.kind === "collection"
      ? q.eq("owner_id", scope.ownerId).in("status", statuses)
      : q;
  };
  // Діти (учасниці й альбоми всіх гуртів, рядок на статус) можуть перевищити 1000 рядків:
  // читаємо сторінками зі стабільним порядком, щоб нічого не обрізалось мовчки.
  const loadChildren = async (): Promise<{ data: FacetRow[]; error: unknown }> => {
    if (groupsOnly) return { data: [], error: null };
    const all: FacetRow[] = [];
    for (let from = 0; ; from += FACET_PAGE) {
      let q = base().in("kind", ["member", "album"]).order("name").order("item_id");
      if (scope.kind === "collection") q = q.order("status");
      const { data, error } = await q.range(from, from + FACET_PAGE - 1).returns<FacetRow[]>();
      if (error) return { data: [], error };
      all.push(...(data ?? []));
      if ((data ?? []).length < FACET_PAGE) return { data: all, error: null };
    }
  };
  const [groupsRes, childRes] = await Promise.all([
    base().eq("kind", "group").order("name").returns<FacetRow[]>(),
    loadChildren(),
  ]);
  if (groupsRes.error) console.error("collection facets (groups) failed", groupsRes.error);
  if (childRes.error) console.error("collection facets (children) failed", childRes.error);

  const children = dedupeFacets(childRes.data);
  return {
    error: !!(groupsRes.error || childRes.error),
    groups: dedupeFacets(groupsRes.data ?? []).map((r) => ({ id: r.item_id, name: r.name })),
    members: children
      .filter((r) => r.kind === "member")
      .map((r) => ({ id: r.item_id, name: r.name, group_id: r.group_id })),
    albums: children
      .filter((r) => r.kind === "album")
      .map((r) => ({
        id: r.item_id,
        group_id: r.group_id,
        title: r.name,
        year: r.year,
        release_date: r.release_date,
      }))
      .sort(compareAlbumsByRelease),
  };
}
