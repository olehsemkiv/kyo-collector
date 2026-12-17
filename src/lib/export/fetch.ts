import { ExportAbortedError, ExportError, throwIfAborted } from "./errors";
import type { ExportRaw } from "./types";

export const PAGE_SIZE = 1000;

export type PageResult = {
  data: unknown[] | null;
  error: { message: string; code?: string; status?: number } | null;
  status?: number;
};

/** Мінімальний інтерфейс запиту PostgREST, який нам потрібен (supabase-js йому відповідає). */
export interface ExportQuery {
  order(column: string, options?: { ascending?: boolean }): ExportQuery;
  range(from: number, to: number): PromiseLike<PageResult>;
}

export interface ExportClient {
  from(table: string): { select(columns: string): ExportQuery };
}

function isSessionError(error: { code?: string; status?: number; message?: string }, status?: number): boolean {
  return (
    error.code === "PGRST301" ||
    error.code === "PGRST303" ||
    status === 401 ||
    error.status === 401 ||
    /jwt/i.test(error.message ?? "")
  );
}

/**
 * Читає всі сторінки по `pageSize` (PostgREST max-rows = 1000): доки сторінка не прийде неповною.
 * Помилка на будь-якій сторінці — виняток (часткові дані в архів не потрапляють).
 */
export async function fetchAllPages<T>(
  fetchPage: (from: number, to: number) => PromiseLike<PageResult>,
  options: { pageSize?: number; signal?: AbortSignal } = {},
): Promise<T[]> {
  const pageSize = options.pageSize ?? PAGE_SIZE;
  const all: T[] = [];
  for (let from = 0; ; from += pageSize) {
    throwIfAborted(options.signal);
    const res = await fetchPage(from, from + pageSize - 1);
    throwIfAborted(options.signal);
    if (res.error) {
      throw new ExportError(isSessionError(res.error, res.status) ? "session" : "data", res.error.message, {
        cause: res.error,
      });
    }
    const rows = (res.data ?? []) as T[];
    all.push(...rows);
    if (rows.length < pageSize) return all;
  }
}

type TableSpec = { key: keyof ExportRaw; table: string; columns: string; order: string[] };

export const EXPORT_TABLES: readonly TableSpec[] = [
  { key: "profiles", table: "profiles", columns: "id,username,display_name,avatar_url,favorite_member_id,favorite_album_id", order: ["id"] },
  { key: "groups", table: "groups", columns: "id,name,kind,photo_path,created_by,created_at", order: ["id"] },
  { key: "members", table: "members", columns: "id,group_id,name,photo_path,created_by,created_at", order: ["id"] },
  { key: "albums", table: "albums", columns: "id,group_id,title,year,release_date,cover_path,cover_color,created_by,created_at", order: ["id"] },
  { key: "tags", table: "tags", columns: "id,name,is_system,created_by,created_at", order: ["id"] },
  { key: "cards", table: "cards", columns: "id,owner_id,group_id,member_id,album_id,caption,image_path,created_at,updated_at", order: ["id"] },
  { key: "cardTags", table: "card_tags", columns: "card_id,tag_id", order: ["card_id", "tag_id"] },
  { key: "cardMembers", table: "card_members", columns: "card_id,member_id", order: ["card_id", "member_id"] },
  { key: "collectionItems", table: "collection_items", columns: "user_id,card_id,status,quantity,note,added_at,featured_at", order: ["user_id", "card_id"] },
  {
    key: "templates",
    table: "templates",
    columns:
      "id,title,description,created_by,created_at,updated_at,kind,rule_group_id,rule_member_ids,rule_album_ids,rule_album_none,rule_exclude_album_ids,rule_exclude_album_none,rule_tag_ids,rule_exclude_tag_ids",
    order: ["id"],
  },
  { key: "templateSections", table: "template_sections", columns: "id,template_id,title,position,album_id", order: ["id"] },
  { key: "templateCards", table: "template_cards", columns: "template_id,section_id,card_id,position", order: ["section_id", "card_id"] },
  { key: "templateSaves", table: "template_saves", columns: "user_id,template_id", order: ["user_id", "template_id"] },
];

/** Читає всі таблиці по черзі; `onProgress(done, total)` після кожної. */
export async function fetchExportRaw(
  client: ExportClient,
  options: { signal?: AbortSignal; onProgress?: (done: number, total: number) => void } = {},
): Promise<ExportRaw> {
  const result: Record<string, unknown[]> = {};
  const total = EXPORT_TABLES.length;
  options.onProgress?.(0, total);
  for (const [i, spec] of EXPORT_TABLES.entries()) {
    try {
      result[spec.key] = await fetchAllPages<unknown>(
        (from, to) => {
          let q = client.from(spec.table).select(spec.columns);
          for (const col of spec.order) q = q.order(col, { ascending: true });
          return q.range(from, to);
        },
        { signal: options.signal },
      );
    } catch (e) {
      if (e instanceof ExportAbortedError || e instanceof ExportError) throw e;
      // Мережевий збій fetch тощо.
      throw new ExportError("data", e instanceof Error ? e.message : "network", { cause: e });
    }
    options.onProgress?.(i + 1, total);
  }
  return result as unknown as ExportRaw;
}
