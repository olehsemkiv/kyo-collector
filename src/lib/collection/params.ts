import { isUuid, normalizeName } from "@/lib/catalog/validation";
import { COLLECTION_STATUSES, type StatusFilter } from "./status";

export type CollectionSort = "new" | "old" | "caption" | "group" | "qty";

export type CollectionFilters = {
  groupId: string | null;
  memberId: string | null;
  albumId: string | null;
  tagIds: string[];
  q: string | null;
  dup: boolean;
  /** Таб статусу: «owned» (дефолт) = в наявності + в дорозі. */
  status: StatusFilter;
  sort: CollectionSort;
  page: number;
};

export type RawSearchParams = Record<string, string | string[] | undefined>;

export const COLLECTION_PAGE_SIZE = 48;
export const MAX_TAG_FILTERS = 20;
export const MAX_Q_LENGTH = 100;
export const MAX_PAGE = 10000;

export const SORT_OPTIONS: { value: CollectionSort; label: string }[] = [
  { value: "new", label: "Спочатку нові" },
  { value: "old", label: "Спочатку старі" },
  { value: "caption", label: "Підпис А–Я" },
  { value: "group", label: "Група → учасниця" },
  { value: "qty", label: "Найбільше копій" },
];

/** У каталозі немає кількості копій, тож і сортування за нею. */
export const SORT_OPTIONS_CATALOG = SORT_OPTIONS.filter((o) => o.value !== "qty");

const SORT_VALUES = new Set<string>(SORT_OPTIONS.map((o) => o.value));

export type ParseMode = "collection" | "catalog";

function all(v: string | string[] | undefined): string[] {
  if (v === undefined) return [];
  return Array.isArray(v) ? v : [v];
}

function first(v: string | string[] | undefined): string | undefined {
  return all(v)[0];
}

function uuidParam(v: string | string[] | undefined): string | null {
  const s = first(v);
  return typeof s === "string" && isUuid(s) ? s.toLowerCase() : null;
}

/** `catalog`: статуси, дублікати й сортування за кількістю не діють (їх ігноруємо). */
export function parseCollectionParams(
  raw: RawSearchParams,
  opts: { mode?: ParseMode } = {},
): CollectionFilters {
  const catalog = opts.mode === "catalog";
  const groupId = uuidParam(raw.group);
  const memberId = groupId ? uuidParam(raw.member) : null;
  const albumId = groupId ? uuidParam(raw.album) : null;

  const tagIds: string[] = [];
  for (const t of all(raw.tag)) {
    if (typeof t !== "string" || !isUuid(t)) continue;
    const id = t.toLowerCase();
    if (!tagIds.includes(id)) tagIds.push(id);
    if (tagIds.length >= MAX_TAG_FILTERS) break;
  }

  let q: string | null = null;
  const qRaw = first(raw.q);
  if (typeof qRaw === "string") {
    const cleaned = normalizeName(qRaw.replace(/[*\u0000]/g, ""));
    const cut = [...cleaned].slice(0, MAX_Q_LENGTH).join("").trim();
    q = cut === "" ? null : cut;
  }

  const statusRaw = first(raw.status);
  const status: StatusFilter =
    !catalog && typeof statusRaw === "string" && (COLLECTION_STATUSES as readonly string[]).includes(statusRaw)
      ? (statusRaw as StatusFilter)
      : "owned";

  const sortRaw = first(raw.sort);
  const sort: CollectionSort =
    typeof sortRaw === "string" && SORT_VALUES.has(sortRaw) && !(catalog && sortRaw === "qty")
      ? (sortRaw as CollectionSort)
      : "new";

  const pageRaw = first(raw.page);
  let page = 1;
  if (typeof pageRaw === "string" && /^\d{1,5}$/.test(pageRaw)) {
    const n = Number(pageRaw);
    if (n >= 1 && n <= MAX_PAGE) page = n;
  }

  return { groupId, memberId, albumId, tagIds, q, dup: !catalog && first(raw.dup) === "1", status, sort, page };
}

/** Відкидає значення, яких немає серед доступних опцій (групи/учасниці/альбоми колекції власника, теги каталогу). */
export function sanitizeCollectionFilters(
  f: CollectionFilters,
  known: {
    groupIds: Set<string>;
    selected: { members: { id: string }[]; albums: { id: string }[] } | null;
    tagIds: Set<string>;
  },
): CollectionFilters {
  const groupOk = f.groupId !== null && known.groupIds.has(f.groupId) && known.selected !== null;
  const groupId = groupOk ? f.groupId : null;
  const memberId =
    groupId && f.memberId && known.selected!.members.some((m) => m.id === f.memberId)
      ? f.memberId
      : null;
  const albumId =
    groupId && f.albumId && known.selected!.albums.some((a) => a.id === f.albumId)
      ? f.albumId
      : null;
  return { ...f, groupId, memberId, albumId, tagIds: f.tagIds.filter((t) => known.tagIds.has(t)) };
}

export function buildCollectionHref(
  basePath: string,
  f: CollectionFilters,
  patch?: Partial<CollectionFilters>,
): string {
  let next: CollectionFilters = { ...f, ...patch };
  if (patch) {
    if ("groupId" in patch && patch.groupId !== f.groupId) {
      next = { ...next, memberId: patch.memberId ?? null, albumId: patch.albumId ?? null };
    }
    if (!("page" in patch)) {
      const changed = (Object.keys(patch) as (keyof CollectionFilters)[]).some(
        (k) => k !== "page" && JSON.stringify(patch[k]) !== JSON.stringify(f[k]),
      );
      if (changed) next = { ...next, page: 1 };
    }
  }
  const p = new URLSearchParams();
  if (next.groupId) p.append("group", next.groupId);
  if (next.memberId) p.append("member", next.memberId);
  if (next.albumId) p.append("album", next.albumId);
  for (const t of [...next.tagIds].sort()) p.append("tag", t);
  if (next.q) p.append("q", next.q);
  if (next.dup) p.append("dup", "1");
  if (next.status !== "owned") p.append("status", next.status);
  if (next.sort !== "new") p.append("sort", next.sort);
  if (next.page > 1) p.append("page", String(next.page));
  const s = p.toString();
  return s ? `${basePath}?${s}` : basePath;
}

export function hasActiveFilters(f: CollectionFilters): boolean {
  return !!(f.groupId || f.memberId || f.albumId || f.tagIds.length > 0 || f.q || f.dup);
}

/** Фільтри «з нуля», але з тим самим табом статусу (для «Скинути фільтри»). */
export function resetFilters(f: CollectionFilters): CollectionFilters {
  return { ...parseCollectionParams({}), status: f.status };
}

/** Для клієнтського submit: значення форми -> фільтри (page завжди 1). */
export function filtersFromFormData(
  fd: FormData,
  opts: { mode?: ParseMode } = {},
): CollectionFilters {
  const raw: RawSearchParams = {};
  for (const key of ["group", "member", "album", "q", "dup", "status", "sort"]) {
    const v = fd.get(key);
    if (typeof v === "string") raw[key] = v;
  }
  raw.tag = fd.getAll("tag").filter((v): v is string => typeof v === "string");
  return { ...parseCollectionParams(raw, opts), page: 1 };
}
