import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...a: unknown[]) => revalidatePath(...a) }));
vi.mock("@/lib/auth/dal", () => ({ requireUser: async () => ({ id: "user-1" }) }));
vi.mock("@/lib/supabase/env", () => ({ getSupabaseEnv: () => ({ url: "https://x.supabase.co" }) }));

let calls: unknown[][];
let result: { data: unknown; error: unknown };
function builder() {
  const b: Record<string, unknown> = {};
  for (const m of ["update", "eq", "select"]) {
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

import { updateFavorites } from "./actions";

const M = "11111111-1111-4111-8111-111111111111";
const A = "22222222-2222-4222-8222-222222222222";
const form = (m: string | null, a: string | null) => {
  const f = new FormData();
  if (m !== null) f.set("favoriteMemberId", m);
  if (a !== null) f.set("favoriteAlbumId", a);
  return f;
};
const idle = { status: "idle" as const };

beforeEach(() => {
  calls = [];
  result = { data: [{ id: "user-1" }], error: null };
  revalidatePath.mockClear();
});

describe("updateFavorites", () => {
  it("успіх: update з обома полями для свого профілю", async () => {
    const r = await updateFavorites(idle, form(M, A));
    expect(r).toEqual({ status: "success", message: "Збережено" });
    expect(calls).toContainEqual(["from", "profiles"]);
    expect(calls).toContainEqual([
      "update",
      { favorite_member_id: M, favorite_album_id: A },
    ]);
    expect(calls).toContainEqual(["eq", "id", "user-1"]);
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  });

  it("очищення -> null", async () => {
    await updateFavorites(idle, form(null, ""));
    expect(calls).toContainEqual(["update", { favorite_member_id: null, favorite_album_id: null }]);
  });

  it("23503 -> повідомлення про видалене", async () => {
    result = { data: null, error: { code: "23503" } };
    const r = await updateFavorites(idle, form(M, null));
    expect(r.status).toBe("error");
    expect(r.message).toContain("можливо, їх видалили");
  });

  it("інша помилка або порожній data -> загальна помилка", async () => {
    result = { data: null, error: { code: "XX" } };
    expect((await updateFavorites(idle, form(M, null))).message).toContain("Не вдалося зберегти");
    result = { data: [], error: null };
    expect((await updateFavorites(idle, form(M, null))).status).toBe("error");
  });

  it("невалідний uuid -> без запиту в БД", async () => {
    const r = await updateFavorites(idle, form("abc", null));
    expect(r.status).toBe("error");
    expect(calls).toEqual([]);
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
