import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...a: unknown[]) => revalidatePath(...a) }));
const redirect = vi.fn((url: string) => {
  throw new Error(`NEXT_REDIRECT:${url}`);
});
vi.mock("next/navigation", () => ({ redirect: (u: string) => redirect(u) }));
vi.mock("@/lib/auth/dal", () => ({ requireUser: async () => ({ id: "user-1" }) }));

let result: { data: unknown; error: { code?: string; message?: string; details?: string } | null };
let rpcCalls: unknown[][];
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    rpc: async (...a: unknown[]) => {
      rpcCalls.push(a);
      return result;
    },
    from: () => {
      const b: Record<string, unknown> = {};
      for (const m of ["delete", "eq", "select"]) b[m] = () => b;
      b.then = (res: (v: unknown) => unknown) => Promise.resolve(result).then(res);
      return b;
    },
  }),
}));

import { deleteTemplate, saveTemplate } from "./actions";

const ID = "11111111-1111-4111-8111-111111111111";
const payload = { title: "T", sections: [] };

beforeEach(() => {
  rpcCalls = [];
  revalidatePath.mockReset();
  redirect.mockClear();
  result = { data: null, error: null };
});

describe("saveTemplate: мапінг помилок", () => {
  const cases: [string, { code?: string; message?: string }, RegExp][] = [
    ["too_big", { code: "P0001", message: "kyo:template_too_big" }, /Забагато/],
    ["bad_payload", { code: "P0001", message: "kyo:template_bad_payload" }, /Некоректні дані/],
    ["not_found", { code: "P0001", message: "kyo:template_not_found" }, /Немає прав/],
    ["23503 картка", { code: "23503", message: "template_cards_card_fkey" }, /оновіть/],
    ["23503 альбом", { code: "23503", message: "template_sections_album_fkey" }, /Альбом видалено/],
    ["невідомий", { code: "XX000", message: "boom" }, /Не вдалося зберегти/],
  ];
  for (const [name, error, re] of cases) {
    it(name, async () => {
      result = { data: null, error };
      const r = await saveTemplate(null, payload);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.message).toMatch(re);
      expect(revalidatePath).not.toHaveBeenCalled();
    });
  }
  it("RPC повернув не рядок -> загальна помилка", async () => {
    result = { data: 5, error: null };
    const r = await saveTemplate(null, payload);
    expect(r).toEqual({ ok: false, message: "Не вдалося зберегти. Спробуйте ще раз." });
  });
  it("невалідний payload повертає errors[]", async () => {
    const r = await saveTemplate(null, { title: "", sections: "x" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors!.length).toBeGreaterThan(1);
    expect(rpcCalls).toHaveLength(0);
  });
  it("id не рядок -> Некоректний темплейт", async () => {
    expect(await saveTemplate(5 as unknown as string, payload)).toEqual({ ok: false, message: "Некоректний темплейт" });
  });
});

describe("deleteTemplate", () => {
  it("42501 -> повідомлення про права, без redirect", async () => {
    result = { data: null, error: { code: "42501" } };
    const r = await deleteTemplate(ID);
    expect(r.message).toMatch(/Немає прав/);
    expect(redirect).not.toHaveBeenCalled();
  });
  it("data null без помилки -> не знайдено", async () => {
    result = { data: null, error: null };
    expect((await deleteTemplate(ID)).message).toMatch(/Немає прав/);
  });
  it("успіх: redirect рівно один раз на /templates", async () => {
    result = { data: [{ id: ID }], error: null };
    await expect(deleteTemplate(ID.toUpperCase())).rejects.toThrow("NEXT_REDIRECT:/templates");
    expect(redirect).toHaveBeenCalledTimes(1);
  });
});
