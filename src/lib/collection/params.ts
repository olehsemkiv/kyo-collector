import { isUuid, normalizeName } from "@/lib/catalog/validation";
import { COLLECTION_STATUSES, type StatusFilter } from "./status";

export type CollectionSort = "new" | "old" | "caption" | "group" | "qty";

export type CollectionFilters = {
  /** Гурти (OR всередині); учасниці й альбоми уточнюють лише свій гурт. */
  groupIds: string[];
  memberIds: string[];
  albumIds: string[];
  /** Гурти, у яких вибрано «Інше» (картки без альбому); у URL — `album=none:<groupId>`. */
  noAlbumGroupIds: string[];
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
/** Ліміт вибраних гуртів / учасниць / альбомів. */
export const MAX_ID_FILTERS = 20;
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

/** Лише валідні uuid (нижній регістр), без дублікатів, не більше `max`. */
export function parseUuidList(v: string | string[] | undefined, max: number): string[] {
  const out: string[] = [];
  for (const t of all(v)) {
    if (typeof t !== "string" || !isUuid(t)) continue;
    const id = t.toLowerCase();
    if (!out.includes(id)) out.push(id);
    if (out.length >= max) break;
  }
  return out;
}

const NO_ALBUM_PREFIX = "none:";

/**
 * Параметр `album`: звичайні uuid альбомів і токени `none:<groupId>` («Інше» гурту).
 * Ліміт `max` спільний для обох.
 */
export function parseAlbumParam(
  v: string | string[] | undefined,
  max: number,
): { albumIds: string[]; noAlbumGroupIds: string[] } {
  const albumIds: string[] = [];
  const noAlbumGroupIds: string[] = [];
  for (const t of all(v)) {
    if (typeof t !== "string") continue;
    if (albumIds.length + noAlbumGroupIds.length >= max) break;
    if (t.toLowerCase().startsWith(NO_ALBUM_PREFIX)) {
      const g = t.slice(NO_ALBUM_PREFIX.length);
      if (isUuid(g) && !noAlbumGroupIds.includes(g.toLowerCase())) noAlbumGroupIds.push(g.toLowerCase());
    } else if (isUuid(t) && !albumIds.includes(t.toLowerCase())) {
      albumIds.push(t.toLowerCase());
    }
  }
  return { albumIds, noAlbumGroupIds };
}

/** `catalog`: статуси, дублікати й сортування за кількістю не діють (їх ігноруємо). */
export function parseCollectionParams(
  raw: RawSearchParams,
  opts: { mode?: ParseMode } = {},
): CollectionFilters {
  const catalog = opts.mode === "catalog";
  const groupIds = parseUuidList(raw.group, MAX_ID_FILTERS);
  const memberIds = groupIds.length > 0 ? parseUuidList(raw.member, MAX_ID_FILTERS) : [];
  const albumParam =
    groupIds.length > 0 ? parseAlbumParam(raw.album, MAX_ID_FILTERS) : { albumIds: [], noAlbumGroupIds: [] };
  const albumIds = albumParam.albumIds;
  const noAlbumGroupIds = albumParam.noAlbumGroupIds.filter((g) => groupIds.includes(g));
  const tagIds = parseUuidList(raw.tag, MAX_TAG_FILTERS);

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

  return { groupIds, memberIds, albumIds, noAlbumGroupIds, tagIds, q, dup: !catalog && first(raw.dup) === "1", status, sort, page };
}

/**
 * Відкидає значення, яких немає серед доступних опцій. Учасниці й альбоми лишаються лише
 * якщо їхній гурт серед вибраних.
 */
export function sanitizeCollectionFilters(
  f: CollectionFilters,
  known: {
    groupIds: Set<string>;
    members: { id: string; group_id: string }[];
    albums: { id: string; group_id: string }[];
    tagIds: Set<string>;
    /** Соло-виконавці: їхніх учасниць у фільтрі немає (вибір виконавця їх покриває), тож memberIds відкидаються. */
    soloGroupIds?: Set<string>;
  },
): CollectionFilters {
  const groupIds = f.groupIds.filter((g) => known.groupIds.has(g));
  const chosen = new Set(groupIds);
  const memberGroup = new Map(known.members.map((m) => [m.id, m.group_id]));
  const albumGroup = new Map(known.albums.map((a) => [a.id, a.group_id]));
  const solo = known.soloGroupIds;
  return {
    ...f,
    groupIds,
    memberIds: f.memberIds.filter((m) => {
      const g = memberGroup.get(m) ?? "";
      return chosen.has(g) && !solo?.has(g);
    }),
    albumIds: f.albumIds.filter((a) => chosen.has(albumGroup.get(a) ?? "")),
    noAlbumGroupIds: f.noAlbumGroupIds.filter((g) => chosen.has(g)),
    tagIds: f.tagIds.filter((t) => known.tagIds.has(t)),
  };
}

/** Мапи «учасниця/альбом -> гурт» (з фасетів). */
export type OwnerMaps = { memberGroup: Map<string, string>; albumGroup: Map<string, string> };

/** Прибирає гурти разом з їхніми учасницями й альбомами (чипи, форма). Не мутує вхід. */
export function withoutGroups(
  f: CollectionFilters,
  removedGroupIds: string[],
  owner: OwnerMaps,
): CollectionFilters {
  const removed = new Set(removedGroupIds);
  const groupIds = f.groupIds.filter((g) => !removed.has(g));
  if (groupIds.length === 0) return { ...f, groupIds, memberIds: [], albumIds: [], noAlbumGroupIds: [], page: 1 };
  return {
    ...f,
    groupIds,
    memberIds: f.memberIds.filter((m) => !removed.has(owner.memberGroup.get(m) ?? "")),
    albumIds: f.albumIds.filter((a) => !removed.has(owner.albumGroup.get(a) ?? "")),
    noAlbumGroupIds: f.noAlbumGroupIds.filter((g) => !removed.has(g)),
    page: 1,
  };
}

export function buildCollectionHref(
  basePath: string,
  f: CollectionFilters,
  patch?: Partial<CollectionFilters>,
): string {
  let next: CollectionFilters = { ...f, ...patch };
  if (patch) {
    if (!("page" in patch)) {
      const changed = (Object.keys(patch) as (keyof CollectionFilters)[]).some(
        (k) => k !== "page" && JSON.stringify(patch[k]) !== JSON.stringify(f[k]),
      );
      if (changed) next = { ...next, page: 1 };
    }
  }
  const p = new URLSearchParams();
  for (const g of [...next.groupIds].sort()) p.append("group", g);
  // member/album без гурту ігноруються парсером, тож їх і не пишемо
  if (next.groupIds.length > 0) {
    for (const m of [...next.memberIds].sort()) p.append("member", m);
    for (const a of [...next.albumIds].sort()) p.append("album", a);
    for (const g of [...next.noAlbumGroupIds].sort()) p.append("album", `${NO_ALBUM_PREFIX}${g}`);
  }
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
  return !!(
    f.groupIds.length > 0 ||
    f.memberIds.length > 0 ||
    f.albumIds.length > 0 ||
    f.noAlbumGroupIds.length > 0 ||
    f.tagIds.length > 0 ||
    f.q ||
    f.dup
  );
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
  for (const key of ["q", "dup", "status", "sort"]) {
    const v = fd.get(key);
    if (typeof v === "string") raw[key] = v;
  }
  for (const key of ["group", "member", "album", "tag"]) {
    raw[key] = fd.getAll(key).filter((v): v is string => typeof v === "string");
  }
  return { ...parseCollectionParams(raw, opts), page: 1 };
}

/** Посилання на колекцію/каталог з вибраним гуртом (і, за потреби, учасницею, альбомом, табом статусу). */
export function collectionGroupHref(
  basePath: string,
  groupId: string,
  opts: {
    memberId?: string | null;
    albumId?: string | null;
    tagIds?: readonly string[];
    status?: StatusFilter;
  } = {},
): string {
  return buildCollectionHref(basePath, {
    ...parseCollectionParams({}),
    groupIds: [groupId],
    memberIds: opts.memberId ? [opts.memberId] : [],
    albumIds: opts.albumId && opts.albumId !== "none" ? [opts.albumId] : [],
    noAlbumGroupIds: opts.albumId === "none" ? [groupId] : [],
    tagIds: opts.tagIds ? [...opts.tagIds] : [],
    ...(opts.status ? { status: opts.status } : {}),
  });
}
