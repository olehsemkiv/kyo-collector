import { describe, expect, it, vi } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { ExportAbortedError } from "./errors";
import type { ExportClient } from "./fetch";
import { downloadPhotos } from "./photos";
import { runExport } from "./run";
import { createZip } from "./zip";
import type { PhotoJob } from "./types";

const jobs = (n: number): PhotoJob[] => Array.from({ length: n }, (_, i) => ({ url: `https://x/p${i}.webp`, path: `photos/p${i}.webp` }));
const ok = (b = 1) => new Response(new Uint8Array([b]));
const noSleep = async () => {};

describe("downloadPhotos (прогалини)", () => {
  it("ліміт паралелізму рівно N і досягається; усі файли завантажені", async () => {
    let cur = 0, max = 0;
    const f = (async () => {
      cur++; max = Math.max(max, cur);
      await new Promise((r) => setTimeout(r, 5));
      cur--;
      return ok();
    }) as unknown as typeof fetch;
    const r = await downloadPhotos(jobs(30), { concurrency: 4, fetchImpl: f });
    expect(max).toBe(4);
    expect(Object.keys(r.files)).toHaveLength(30);
    expect(r.missing).toEqual([]);
  });

  it("concurrency 0 або від'ємний не зависає (мінімум 1)", async () => {
    const f = (async () => ok()) as unknown as typeof fetch;
    for (const c of [0, -3]) {
      const r = await downloadPhotos(jobs(3), { concurrency: c, fetchImpl: f });
      expect(Object.keys(r.files)).toHaveLength(3);
    }
  });

  it("порожній список → порожній результат, прогрес (0,0)", async () => {
    const onProgress = vi.fn();
    const f = vi.fn();
    const r = await downloadPhotos([], { fetchImpl: f as unknown as typeof fetch, onProgress });
    expect(r).toEqual({ files: {}, missing: [] });
    expect(f).not.toHaveBeenCalled();
    expect(onProgress).toHaveBeenCalledWith(0, 0);
  });

  it("усі падають (500) → усі в missing, retries+1 спроб на кожне, увесь список опрацьовано", async () => {
    const f = vi.fn(async () => new Response("no", { status: 500 })) as unknown as typeof fetch;
    const r = await downloadPhotos(jobs(7), { retries: 2, fetchImpl: f, sleep: noSleep });
    expect(r.missing).toHaveLength(7);
    expect(Object.keys(r.files)).toHaveLength(0);
    expect(f).toHaveBeenCalledTimes(7 * 3);
    expect(r.missing[0]!.reason).toBe("HTTP 500");
  });

  it("retries: 0 → одна спроба; 408 і 429 повторюються, 403/410 ні", async () => {
    const codes: Record<string, number> = { "https://x/p0.webp": 408, "https://x/p1.webp": 429, "https://x/p2.webp": 403, "https://x/p3.webp": 410 };
    const calls: Record<string, number> = {};
    const f = (async (u: string) => {
      calls[u] = (calls[u] ?? 0) + 1;
      return new Response("x", { status: codes[u]! });
    }) as unknown as typeof fetch;
    await downloadPhotos(jobs(4), { retries: 2, fetchImpl: f, sleep: noSleep });
    expect(calls["https://x/p0.webp"]).toBe(3);
    expect(calls["https://x/p1.webp"]).toBe(3);
    expect(calls["https://x/p2.webp"]).toBe(1);
    expect(calls["https://x/p3.webp"]).toBe(1);
    const once = vi.fn(async () => new Response("x", { status: 500 })) as unknown as typeof fetch;
    await downloadPhotos(jobs(1), { retries: 0, fetchImpl: once, sleep: noSleep });
    expect(once).toHaveBeenCalledTimes(1);
  });

  it("пауза між повторами зростає лінійно (delay*(n+1))", async () => {
    const sleeps: number[] = [];
    const f = (async () => new Response("x", { status: 503 })) as unknown as typeof fetch;
    await downloadPhotos(jobs(1), { retries: 2, retryDelayMs: 100, fetchImpl: f, sleep: async (ms) => { sleeps.push(ms); } });
    expect(sleeps).toEqual([100, 200]);
  });

  it("змішаний результат: частина ок, частина в missing, прогрес доходить до total", async () => {
    const f = (async (u: string) => (u.endsWith("p1.webp") || u.endsWith("p3.webp") ? new Response("x", { status: 404 }) : ok())) as unknown as typeof fetch;
    const prog: Array<[number, number]> = [];
    const r = await downloadPhotos(jobs(5), { fetchImpl: f, sleep: noSleep, onProgress: (d, t) => prog.push([d, t]) });
    expect(Object.keys(r.files).sort()).toEqual(["photos/p0.webp", "photos/p2.webp", "photos/p4.webp"]);
    expect(r.missing.map((m) => m.path).sort()).toEqual(["photos/p1.webp", "photos/p3.webp"]);
    expect(prog.at(-1)).toEqual([5, 5]);
  });

  it("порожнє тіло 200 OK зараховується як файл (0 байт), а не падіння", async () => {
    const f = (async () => new Response(new Uint8Array(0))) as unknown as typeof fetch;
    const r = await downloadPhotos(jobs(1), { fetchImpl: f });
    expect(r.files["photos/p0.webp"]).toHaveLength(0);
  });

  it("abort до старту: fetch не викликається", async () => {
    const ac = new AbortController();
    ac.abort();
    const f = vi.fn();
    await expect(downloadPhotos(jobs(3), { signal: ac.signal, fetchImpl: f as unknown as typeof fetch })).rejects.toBeInstanceOf(ExportAbortedError);
    expect(f).not.toHaveBeenCalled();
  });

  it("abort під час польоту (fetch reject AbortError) → ExportAbortedError, не missing", async () => {
    const ac = new AbortController();
    const f = (async (_u: string, init?: RequestInit) =>
      new Promise((_res, rej) => {
        init?.signal?.addEventListener("abort", () => rej(new DOMException("aborted", "AbortError")));
        setTimeout(() => ac.abort(), 1);
      })) as unknown as typeof fetch;
    await expect(downloadPhotos(jobs(5), { signal: ac.signal, fetchImpl: f, concurrency: 2 })).rejects.toBeInstanceOf(ExportAbortedError);
  });

  it("abort під час паузи між повторами не запускає нову спробу", async () => {
    const ac = new AbortController();
    const f = vi.fn(async () => new Response("x", { status: 500 }));
    await expect(
      downloadPhotos(jobs(1), { signal: ac.signal, fetchImpl: f as unknown as typeof fetch, retries: 3, sleep: async () => ac.abort() }),
    ).rejects.toBeInstanceOf(ExportAbortedError);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("abort, що стався після останнього фото, теж скасовує експорт", async () => {
    const ac = new AbortController();
    const f = (async () => { ac.abort(); return ok(); }) as unknown as typeof fetch;
    await expect(downloadPhotos(jobs(1), { signal: ac.signal, fetchImpl: f })).rejects.toBeInstanceOf(ExportAbortedError);
  });
});

const U1 = "11111111-1111-4111-8111-111111111111";
const G1 = "aaaaaaa1-0000-4000-8000-000000000001";
const mkClient = (tables: Record<string, unknown[]>): ExportClient => ({
  from(table) {
    return {
      select() {
        const q = { order: () => q, range: async (from: number) => ({ data: from === 0 ? (tables[table] ?? []) : [], error: null }) };
        return q;
      },
    };
  },
});
const manyCards = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    id: `0000000${i}-0000-4000-8000-00000000000${i}`, owner_id: U1, group_id: G1, member_id: null, album_id: null,
    caption: "same", image_path: `${U1}/0000000${i}-0000-4000-8000-000000000000.webp`,
    created_at: `2026-12-01T10:0${i}:00Z`, updated_at: "2026-12-01T10:00:00Z",
  }));
const base = {
  profiles: [{ id: U1, username: "oleh", display_name: "О", avatar_url: null, favorite_member_id: null, favorite_album_id: null }],
  groups: [{ id: G1, name: "ITZY", kind: "group", photo_path: null, created_by: U1, created_at: "2026-12-01T00:00:00Z" }],
};

describe("runExport (прогалини)", () => {
  it("усі фото падають: експорт НЕ падає, ZIP валідний, manifest перелічує всі missingPhotos", async () => {
    const f = (async () => new Response("x", { status: 404 })) as unknown as typeof fetch;
    const { zip, summary } = await runExport({
      client: mkClient({ ...base, cards: manyCards(4) }),
      supabaseUrl: "https://proj.supabase.co",
      exportedBy: "oleh",
      fetchImpl: f,
    });
    expect(summary.photos).toBe(0);
    expect(summary.missing).toHaveLength(4);
    const files = unzipSync(zip);
    expect(Object.keys(files).filter((k) => k.startsWith("photos/"))).toEqual([]);
    const manifest = JSON.parse(strFromU8(files["manifest.json"]!));
    expect(manifest.missingPhotos).toHaveLength(4);
    expect(manifest.counts.cards).toBe(4);
    expect(manifest.counts.photos).toBe(4);
    expect(files["csv/cards.csv"]).toBeDefined();
    expect(files["README.txt"]).toBeDefined();
  });

  it("однакові назви карток → усі фото в ZIP під різними іменами, нічого не перезаписано", async () => {
    let n = 0;
    const f = (async () => ok(++n)) as unknown as typeof fetch;
    const { zip, summary } = await runExport({
      client: mkClient({ ...base, cards: manyCards(5) }),
      supabaseUrl: "https://proj.supabase.co",
      exportedBy: null,
      fetchImpl: f,
    });
    const photos = Object.keys(unzipSync(zip)).filter((k) => k.startsWith("photos/"));
    expect(photos).toHaveLength(5);
    expect(summary.photos).toBe(5);
  });

  it("abort під час завантаження фото → ExportAbortedError, архів не створюється", async () => {
    const ac = new AbortController();
    const f = (async () => { ac.abort(); return ok(); }) as unknown as typeof fetch;
    await expect(
      runExport({ client: mkClient({ ...base, cards: manyCards(3) }), supabaseUrl: "https://p.supabase.co", exportedBy: null, signal: ac.signal, fetchImpl: f }),
    ).rejects.toBeInstanceOf(ExportAbortedError);
  });

  it("abort під час читання даних → ExportAbortedError, фото не качаються", async () => {
    const ac = new AbortController();
    const f = vi.fn();
    const client: ExportClient = {
      from() {
        return { select() { const q = { order: () => q, range: async () => { ac.abort(); return { data: [], error: null }; } }; return q; } };
      },
    };
    await expect(runExport({ client, supabaseUrl: "https://p.supabase.co", exportedBy: null, signal: ac.signal, fetchImpl: f as unknown as typeof fetch })).rejects.toBeInstanceOf(ExportAbortedError);
    expect(f).not.toHaveBeenCalled();
  });
});

describe("createZip / розпаковка (прогалини)", () => {
  it("порожній архів валідний", async () => {
    const zip = await createZip({}, {});
    expect(Object.keys(unzipSync(zip))).toEqual([]);
  });

  it("байти фото збігаються побітово (в т.ч. 0x00/0xFF і великий файл)", async () => {
    const big = new Uint8Array(300_000).map((_, i) => (i * 31) % 256);
    const out = unzipSync(await createZip({}, { "photos/a.webp": big, "photos/b.webp": new Uint8Array([0, 255, 0]) }));
    expect(Buffer.compare(Buffer.from(out["photos/a.webp"]!), Buffer.from(big))).toBe(0);
    expect(Array.from(out["photos/b.webp"]!)).toEqual([0, 255, 0]);
  });

  it("UTF-8 імена (кирилиця, хангиль, емодзі) і BOM у CSV зберігаються", async () => {
    const names = ["photos/cards/ITZY/Інше/예지 💜 - abcdef12.webp", "csv/cards.csv"];
    const out = unzipSync(await createZip({ "csv/cards.csv": "﻿id\r\n" }, { [names[0]!]: new Uint8Array([1]) }));
    expect(Object.keys(out).sort()).toEqual([...names].sort());
    expect(Array.from(out["csv/cards.csv"]!.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf]);
  });

  it("жоден запис не має шляху з '..', абсолютного або з '\\' (zip-slip у власному експорті)", async () => {
    const { buildExport } = await import("./build");
    const raw = {
      profiles: [{ id: U1, username: "../../evil", display_name: "x", avatar_url: null, favorite_member_id: null, favorite_album_id: null }],
      groups: [{ id: G1, name: "..\\..", kind: "group" as const, photo_path: `${U1}/a.webp`, created_by: U1, created_at: "2026-12-01T00:00:00Z" }],
      members: [], albums: [], tags: [], cardTags: [], cardMembers: [], collectionItems: [{ user_id: U1, card_id: "x", status: "have" as const, quantity: 1, note: null, added_at: "2026-12-01T00:00:00Z", featured_at: null }],
      templates: [], templateSections: [], templateCards: [], templateSaves: [],
      cards: manyCards(1).map((c) => ({ ...c, caption: "../../../etc/passwd", group_id: G1 })),
    };
    const r = buildExport(raw, { supabaseUrl: "https://p.supabase.co", exportedAt: new Date(), exportedBy: null });
    for (const p of [...Object.keys(r.files), ...r.photos.map((x) => x.path)]) {
      expect(p, p).not.toMatch(/(^|\/)\.\.(\/|$)/);
      expect(p, p).not.toMatch(/^\/|\\/);
    }
  });
});
