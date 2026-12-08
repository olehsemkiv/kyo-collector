import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

type Call = [string, ...unknown[]];
let calls: Call[];
let result: { data: unknown; error: unknown };

function builder() {
  const b: Record<string, unknown> = {};
  for (const m of ["select", "eq", "not", "order", "limit", "returns"]) {
    b[m] = (...args: unknown[]) => {
      calls.push([m, ...args]);
      return b;
    };
  }
  b.then = (res: (v: unknown) => unknown) => Promise.resolve(result).then(res);
  return b;
}

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: (t: string) => {
      calls.push(["from", t]);
      return builder();
    },
  }),
}));

import { listShowcaseCards } from "./queries";
import { SHOWCASE_LIMIT } from "./showcase";

const row = (over: Record<string, unknown> = {}) => ({
  id: "c1",
  caption: "Cap",
  image_path: "u/c.webp",
  quantity: 2,
  created_at: "2026-01-01",
  status: "have",
  group_id: "g1",
  group_name: "G",
  group_kind: "group",
  member_id: "m1",
  member_name: "M",
  members: [{ id: "m1", name: "M" }],
  album_title: "Alb",
  featured_at: "2026-02-01T00:00:00Z",
  ...over,
});

beforeEach(() => {
  calls = [];
  result = { data: [], error: null };
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("listShowcaseCards", () => {
  it("будує запит: view, власник, have, featured not null, порядок, ліміт", async () => {
    await listShowcaseCards("owner-1");
    expect(calls).toContainEqual(["from", "collection_cards"]);
    expect(calls).toContainEqual(["eq", "owner_id", "owner-1"]);
    expect(calls).toContainEqual(["eq", "status", "have"]);
    expect(calls).toContainEqual(["not", "featured_at", "is", null]);
    expect(calls).toContainEqual(["limit", SHOWCASE_LIMIT]);
    const orders = calls.filter((c) => c[0] === "order");
    expect(orders).toEqual([
      ["order", "featured_at", { ascending: false }],
      ["order", "id", { ascending: false }],
    ]);
    const sel = calls.find((c) => c[0] === "select")![1] as string;
    expect(sel).toContain("featured_at");
  });

  it("мапить рядки в CardListItem з featured=true", async () => {
    result = { data: [row(), row({ id: "c2", member_id: null, member_name: null, members: [], quantity: null })], error: null };
    const { items, error } = await listShowcaseCards("o");
    expect(error).toBe(false);
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      id: "c1",
      quantity: 2,
      status: "have",
      featured: true,
      group: { id: "g1", name: "G", kind: "group" },
      members: [{ id: "m1", name: "M" }],
    });
    expect(items[1].members).toEqual([]);
    expect(items[1].quantity).toBe(1);
  });

  it("featured_at null/відсутнє -> featured=false", async () => {
    result = { data: [row({ featured_at: null })], error: null };
    expect((await listShowcaseCards("o")).items[0].featured).toBe(false);
  });

  it("data null -> порожній список без помилки", async () => {
    result = { data: null, error: null };
    expect(await listShowcaseCards("o")).toEqual({ items: [], error: false });
  });

  it("помилка БД -> error:true і порожній список", async () => {
    result = { data: null, error: { message: "boom" } };
    expect(await listShowcaseCards("o")).toEqual({ items: [], error: true });
  });
});
