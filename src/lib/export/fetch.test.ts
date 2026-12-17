import { describe, expect, it, vi } from "vitest";
import { ExportAbortedError, ExportError } from "./errors";
import { EXPORT_TABLES, fetchAllPages, fetchExportRaw, type ExportClient, type PageResult } from "./fetch";

const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ i }));
const ok = (data: unknown[]): PageResult => ({ data, error: null });

describe("fetchAllPages", () => {
  it("склеює сторінки 1000+1000+3 і зупиняється на неповній", async () => {
    const pages = [rows(1000), rows(1000), rows(3)];
    const fn = vi.fn(async () => ok(pages.shift()!));
    const all = await fetchAllPages(fn);
    expect(all).toHaveLength(2003);
    expect(fn.mock.calls).toEqual([
      [0, 999],
      [1000, 1999],
      [2000, 2999],
    ]);
  });

  it("на рівно 1000 робить ще один запит і отримує 0", async () => {
    const pages = [rows(1000), []];
    const fn = vi.fn(async () => ok(pages.shift()!));
    expect(await fetchAllPages(fn)).toHaveLength(1000);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("помилка на другій сторінці → виняток", async () => {
    const pages: PageResult[] = [ok(rows(1000)), { data: null, error: { message: "boom" } }];
    await expect(fetchAllPages(async () => pages.shift()!)).rejects.toMatchObject({ kind: "data" });
  });

  it("PGRST301 / 401 → помилка сесії", async () => {
    await expect(
      fetchAllPages(async () => ({ data: null, error: { message: "JWT expired", code: "PGRST301" } })),
    ).rejects.toMatchObject({ kind: "session" });
    await expect(
      fetchAllPages(async () => ({ data: null, status: 401, error: { message: "x" } })),
    ).rejects.toBeInstanceOf(ExportError);
  });

  it("aborted signal зупиняє читання", async () => {
    const c = new AbortController();
    const fn = vi.fn(async () => {
      c.abort();
      return ok(rows(1000));
    });
    await expect(fetchAllPages(fn, { signal: c.signal })).rejects.toBeInstanceOf(ExportAbortedError);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe("fetchExportRaw", () => {
  it("читає всі 13 таблиць з явними колонками й стабільним порядком", async () => {
    const seen: { table: string; columns: string; order: string[] }[] = [];
    const client: ExportClient = {
      from(table) {
        return {
          select(columns) {
            const order: string[] = [];
            const q = {
              order(col: string) {
                order.push(col);
                return q;
              },
              range: async () => {
                seen.push({ table, columns, order: [...order] });
                return ok([]);
              },
            };
            return q;
          },
        };
      },
    };
    const progress: number[] = [];
    const raw = await fetchExportRaw(client, { onProgress: (d) => progress.push(d) });
    expect(seen).toHaveLength(13);
    expect(Object.keys(raw)).toHaveLength(13);
    expect(progress.at(-1)).toBe(13);
    for (const s of seen) {
      expect(s.columns).not.toBe("*");
      expect(s.columns).not.toMatch(/email/);
      expect(s.order.length).toBeGreaterThan(0);
    }
    expect(EXPORT_TABLES.map((t) => t.table)).not.toContain("allowed_emails");
  });
});
