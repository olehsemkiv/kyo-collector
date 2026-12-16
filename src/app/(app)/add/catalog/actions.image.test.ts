import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

const USER = "11111111-1111-4111-8111-111111111111";
const ID = "22222222-2222-4222-8222-222222222222";
const PATH = `${USER}/33333333-3333-4333-8333-333333333333.webp`;

vi.mock("@/lib/auth/dal", () => ({ requireUser: async () => ({ id: USER }) }));

type Row = Record<string, unknown>;
const state: { row: Row | null; updates: Row[]; table: string | null } = { row: null, updates: [], table: null };

function makeClient() {
  return {
    storage: { from: () => ({ exists: async () => ({ data: true }), remove: async () => ({ error: null }) }) },
    from(table: string) {
      state.table = table;
      const chain = {
        select: () => chain,
        eq: () => chain,
        maybeSingle: async () => ({ data: state.row, error: null }),
        update(payload: Row) {
          state.updates.push(payload);
          return { eq: () => ({ select: async () => ({ data: [{ id: ID }], error: null }) }) };
        },
      };
      return chain;
    },
  };
}
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => makeClient() }));

import { removeCatalogImage, setCatalogImage } from "./actions";

beforeEach(() => {
  state.row = null;
  state.updates = [];
});

describe("setCatalogImage / removeCatalogImage", () => {
  it("альбом: коректний колір пишеться разом з обкладинкою", async () => {
    state.row = { id: ID, cover_path: null };
    const r = await setCatalogImage({ kind: "album", id: ID, path: PATH, color: "#a1b2c3" });
    expect(r.status).toBe("success");
    expect(state.updates[0]).toEqual({ cover_path: PATH, cover_color: "#a1b2c3" });
  });

  it("альбом: некоректний колір -> null, обкладинка все одно ставиться", async () => {
    for (const bad of ["#A1B2C3", "red", "#fff", undefined, null]) {
      state.updates = [];
      state.row = { id: ID, cover_path: null };
      const r = await setCatalogImage({ kind: "album", id: ID, path: PATH, color: bad as string });
      expect(r.status).toBe("success");
      expect(state.updates[0]).toEqual({ cover_path: PATH, cover_color: null });
    }
  });

  it("прибрати обкладинку альбому явно скидає колір", async () => {
    state.row = { id: ID, cover_path: PATH };
    await removeCatalogImage({ kind: "album", id: ID });
    expect(state.updates[0]).toEqual({ cover_path: null, cover_color: null });
  });

  it("учасниця й гурт: колір не пишеться", async () => {
    state.row = { id: ID, photo_path: null, group_id: ID, kind: "group" };
    await setCatalogImage({ kind: "member", id: ID, path: PATH, color: "#a1b2c3" });
    await setCatalogImage({ kind: "group", id: ID, path: PATH, color: "#a1b2c3" });
    expect(state.updates).toEqual([{ photo_path: PATH }, { photo_path: PATH }]);
  });

  it("фото соло-виконавця — помилка, запис не змінюється", async () => {
    state.row = { id: ID, photo_path: null, kind: "solo" };
    const r = await setCatalogImage({ kind: "group", id: ID, path: PATH });
    expect(r).toEqual({ status: "error", message: "Фото соло-виконавця — це фото учасниці" });
    expect(state.updates).toHaveLength(0);
  });

  it("невідомий kind і чужий шлях відхиляються", async () => {
    // @ts-expect-error навмисно некоректний kind
    expect((await setCatalogImage({ kind: "tag", id: ID, path: PATH })).status).toBe("error");
    const foreign = "99999999-9999-4999-8999-999999999999/33333333-3333-4333-8333-333333333333.webp";
    expect((await setCatalogImage({ kind: "group", id: ID, path: foreign })).status).toBe("error");
  });
});
