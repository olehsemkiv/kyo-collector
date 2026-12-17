import { describe, expect, it, vi } from "vitest";
import { ExportAbortedError, ExportError } from "./errors";
import { EXPORT_TABLES, fetchAllPages, fetchExportRaw, PAGE_SIZE, type ExportClient, type PageResult } from "./fetch";

const rows = (n: number, start = 0) => Array.from({ length: n }, (_, i) => ({ i: start + i }));

function pager(total: number) {
  const calls: Array<[number, number]> = [];
  const fn = async (from: number, to: number): Promise<PageResult> => {
    calls.push([from, to]);
    const end = Math.min(to + 1, total);
    return { data: from >= total ? [] : rows(end - from, from), error: null };
  };
  return { fn, calls };
}

describe("fetchAllPages: межі пагінації (прогалини)", () => {
  it.each([
    [0, 1], [1, 1], [999, 1], [1000, 2], [1001, 2], [1999, 2], [2000, 3], [2001, 3], [3000, 4],
  ])("%i рядків → %i запитів, усі рядки без дублів і пропусків", async (total, requests) => {
    const { fn, calls } = pager(total);
    const out = await fetchAllPages<{ i: number }>(fn);
    expect(out).toHaveLength(total);
    expect(out.map((r) => r.i)).toEqual(Array.from({ length: total }, (_, i) => i));
    expect(calls).toHaveLength(requests);
  });

  it("діапазони .range(from,to) суміжні: 0-999, 1000-1999", async () => {
    const { fn, calls } = pager(1500);
    await fetchAllPages(fn);
    expect(calls).toEqual([[0, 999], [1000, 1999]]);
  });

  it("PAGE_SIZE = 1000 (ліміт max-rows PostgREST)", () => {
    expect(PAGE_SIZE).toBe(1000);
  });

  it("data: null без помилки → порожньо", async () => {
    expect(await fetchAllPages(async () => ({ data: null, error: null }))).toEqual([]);
  });

  it("помилка на першій сторінці — ExportError('data'); JWT-повідомлення → 'session'", async () => {
    const e1 = await fetchAllPages(async () => ({ data: null, error: { message: "boom" } })).catch((e) => e);
    expect(e1).toBeInstanceOf(ExportError);
    expect(e1.kind).toBe("data");
    const e2 = await fetchAllPages(async () => ({ data: null, error: { message: "JWT expired" } })).catch((e) => e);
    expect(e2.kind).toBe("session");
    const e3 = await fetchAllPages(async () => ({ data: null, error: { message: "x" }, status: 401 })).catch((e) => e);
    expect(e3.kind).toBe("session");
  });

  it("скасування між сторінками: наступний запит не робиться", async () => {
    const ac = new AbortController();
    const fn = vi.fn(async (): Promise<PageResult> => {
      ac.abort();
      return { data: rows(1000), error: null };
    });
    await expect(fetchAllPages(fn, { signal: ac.signal })).rejects.toBeInstanceOf(ExportAbortedError);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("користувацький pageSize працює (межа pageSize і pageSize+1)", async () => {
    for (const [total, req] of [[5, 2], [6, 2], [4, 1]] as const) {
      const { fn, calls } = pager(total);
      await fetchAllPages(fn, { pageSize: 5 });
      expect(calls.length, String(total)).toBe(req);
    }
  });
});

describe("fetchExportRaw (прогалини)", () => {
  function client(totals: Record<string, number>, failTable?: string, throwTable?: string): ExportClient {
    return {
      from(table) {
        return {
          select() {
            const q = {
              order() { return q; },
              async range(from: number, to: number): Promise<PageResult> {
                if (table === throwTable) throw new TypeError("Failed to fetch");
                if (table === failTable) return { data: null, error: { message: "rls denied", code: "42501" } };
                const total = totals[table] ?? 0;
                const end = Math.min(to + 1, total);
                return { data: from >= total ? [] : rows(end - from, from), error: null };
              },
            };
            return q;
          },
        };
      },
    };
  }

  it("таблиця рівно на 1000 і на 1001 рядок читається повністю", async () => {
    const raw = await fetchExportRaw(client({ cards: 1000, card_tags: 1001, collection_items: 2500 }));
    expect(raw.cards).toHaveLength(1000);
    expect(raw.cardTags).toHaveLength(1001);
    expect(raw.collectionItems).toHaveLength(2500);
    expect(Object.keys(raw)).toHaveLength(EXPORT_TABLES.length);
  });

  it("жодна вибірка не просить email / auth-колонок", () => {
    for (const t of EXPORT_TABLES) {
      expect(t.columns, t.table).not.toMatch(/email|password|token|secret|provider|phone/i);
      expect(t.table).not.toMatch(/allowed_emails|auth\./);
    }
  });

  it("помилка в будь-якій таблиці зупиняє експорт (часткових даних немає)", async () => {
    await expect(fetchExportRaw(client({}, "templates"))).rejects.toMatchObject({ kind: "data" });
  });

  it("мережевий TypeError обгортається в ExportError('data')", async () => {
    const e = await fetchExportRaw(client({}, undefined, "tags")).catch((x) => x);
    expect(e).toBeInstanceOf(ExportError);
    expect(e.kind).toBe("data");
  });

  it("прогрес: 0..total монотонно, total = кількість таблиць", async () => {
    const seen: number[] = [];
    await fetchExportRaw(client({}), { onProgress: (d, t) => { seen.push(d); expect(t).toBe(EXPORT_TABLES.length); } });
    expect(seen[0]).toBe(0);
    expect(seen.at(-1)).toBe(EXPORT_TABLES.length);
    expect([...seen].sort((a, b) => a - b)).toEqual(seen);
  });
});
