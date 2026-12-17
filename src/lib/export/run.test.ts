import { describe, expect, it } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { ExportAbortedError } from "./errors";
import type { ExportClient } from "./fetch";
import { describeProgress, doneMessage, formatBytes, runExport } from "./run";

const U1 = "11111111-1111-4111-8111-111111111111";
const G1 = "aaaaaaa1-0000-4000-8000-000000000001";
const C1 = "eeeeeee1-0000-4000-8000-000000000001";

const tables: Record<string, unknown[]> = {
  profiles: [{ id: U1, username: "oleh", display_name: "О", avatar_url: null, favorite_member_id: null, favorite_album_id: null }],
  groups: [{ id: G1, name: "ITZY", kind: "group", photo_path: null, created_by: U1, created_at: "2026-12-01T00:00:00Z" }],
  cards: [
    { id: C1, owner_id: U1, group_id: G1, member_id: null, album_id: null, caption: "X", image_path: `${U1}/00000001-0000-4000-8000-000000000000.webp`, created_at: "2026-12-01T00:00:00Z", updated_at: "2026-12-01T00:00:00Z" },
  ],
};

const client: ExportClient = {
  from(table) {
    return {
      select() {
        const q = {
          order: () => q,
          range: async (from: number) => ({ data: from === 0 ? (tables[table] ?? []) : [], error: null }),
        };
        return q;
      },
    };
  },
};

describe("runExport", () => {
  it("збирає ZIP з даними, фото й manifest із missingPhotos", async () => {
    const stages = new Set<string>();
    const { zip, summary } = await runExport({
      client,
      supabaseUrl: "https://proj.supabase.co",
      exportedBy: "oleh",
      onProgress: (p) => stages.add(p.stage),
      fetchImpl: (async () => new Response(new Uint8Array([9, 9]))) as unknown as typeof fetch,
    });
    const files = unzipSync(zip);
    const names = Object.keys(files);
    expect(names).toContain("manifest.json");
    expect(names).toContain("data/catalog.json");
    expect(names.some((n) => n.startsWith("photos/cards/ITZY/Інше/"))).toBe(true);
    expect(JSON.parse(strFromU8(files["manifest.json"]!)).missingPhotos).toEqual([]);
    expect(summary).toMatchObject({ cards: 1, photos: 1 });
    expect([...stages]).toEqual(["data", "photos", "zip"]);
  });

  it("фото, що не завантажилось, потрапляє в manifest, архів створюється", async () => {
    const { zip, summary } = await runExport({
      client,
      supabaseUrl: "https://proj.supabase.co",
      exportedBy: null,
      fetchImpl: (async () => new Response("", { status: 404 })) as unknown as typeof fetch,
    });
    expect(summary.missing).toHaveLength(1);
    const manifest = JSON.parse(strFromU8(unzipSync(zip)["manifest.json"]!));
    expect(manifest.missingPhotos).toHaveLength(1);
  });

  it("скасування → ExportAbortedError", async () => {
    const c = new AbortController();
    c.abort();
    await expect(
      runExport({ client, supabaseUrl: "https://x.co", exportedBy: null, signal: c.signal }),
    ).rejects.toBeInstanceOf(ExportAbortedError);
  });
});

describe("підписи", () => {
  it("прогрес і підсумок", () => {
    expect(describeProgress({ stage: "data", done: 4, total: 13 })).toBe("Читаю дані… (5/13)");
    expect(describeProgress({ stage: "photos", done: 120, total: 617 })).toBe("Завантажую фото: 120 з 617");
    expect(describeProgress({ stage: "zip" })).toBe("Пакую архів…");
    expect(formatBytes(3_565_158)).toBe("3,4 МБ");
    expect(doneMessage({ cards: 566, photos: 617, missing: [], bytes: 3_565_158 })).toBe(
      "Готово: 566 карток, 617 фото, 3,4 МБ",
    );
  });
});
