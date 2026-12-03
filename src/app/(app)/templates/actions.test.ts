import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...a: unknown[]) => revalidatePath(...a) }));
const redirect = vi.fn((url: string) => {
  throw new Error(`NEXT_REDIRECT:${url}`);
});
vi.mock("next/navigation", () => ({ redirect: (u: string) => redirect(u) }));
vi.mock("@/lib/auth/dal", () => ({ requireUser: async () => ({ id: "user-1" }) }));

let calls: unknown[][];
let result: { data: unknown; error: { code?: string; message?: string } | null };
function builder() {
  const b: Record<string, unknown> = {};
  for (const m of ["delete", "eq", "select"]) {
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
    rpc: async (fn: string, args: unknown) => {
      calls.push(["rpc", fn, args]);
      return result;
    },
    from: (t: string) => {
      calls.push(["from", t]);
      return builder();
    },
  }),
}));

import { deleteTemplate, saveTemplate } from "./actions";

const ID = "11111111-1111-4111-8111-111111111111";
const C1 = "22222222-2222-4222-8222-222222222222";
const payload = {
  title: "  IVE ",
  description: " ",
  sections: [{ title: "Eleven", album_id: null, card_ids: [C1] }],
};

beforeEach(() => {
  calls = [];
  revalidatePath.mockReset();
  redirect.mockClear();
  result = { data: null, error: null };
});

describe("saveTemplate", () => {
  it("невалідний payload: без RPC і revalidate", async () => {
    const r = await saveTemplate(null, { title: "", sections: [] });
    expect(r.ok).toBe(false);
    expect(calls).toHaveLength(0);
    expect(revalidatePath).not.toHaveBeenCalled();
  });
  it("некоректний id", async () => {
    expect(await saveTemplate("nope", payload)).toEqual({ ok: false, message: "Некоректний темплейт" });
    expect(calls).toHaveLength(0);
  });
  it("створення: нормалізований RPC, повертає id, revalidate", async () => {
    result = { data: ID, error: null };
    expect(await saveTemplate(null, payload)).toEqual({ ok: true, id: ID });
    expect(calls).toContainEqual([
      "rpc",
      "save_template",
      {
        p_id: null,
        p_title: "IVE",
        p_description: null,
        p_sections: [{ title: "Eleven", album_id: null, card_ids: [C1] }],
      },
    ]);
    expect(revalidatePath).toHaveBeenCalledWith("/templates", "layout");
  });
  it("редагування передає p_id", async () => {
    result = { data: ID, error: null };
    await saveTemplate(ID.toUpperCase(), payload);
    expect((calls[0][2] as { p_id: string }).p_id).toBe(ID);
  });
  it("мапінг помилок RPC; без revalidate", async () => {
    result = { data: null, error: { code: "42501", message: "kyo:template_not_found" } };
    expect((await saveTemplate(ID, payload)).ok).toBe(false);
    result = { data: null, error: { code: "23505", message: 'duplicate "template_cards_template_card_key"' } };
    expect(await saveTemplate(ID, payload)).toEqual({ ok: false, message: "Картка вже є в іншому розділі" });
    result = { data: null, error: { code: "22P02" } };
    expect(await saveTemplate(ID, payload)).toEqual({ ok: false, message: "Некоректні дані" });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

describe("deleteTemplate", () => {
  it("лише автор: delete з фільтрами id і created_by, потім redirect", async () => {
    result = { data: [{ id: ID }], error: null };
    await expect(deleteTemplate(ID)).rejects.toThrow("NEXT_REDIRECT:/templates");
    expect(calls).toContainEqual(["eq", "id", ID]);
    expect(calls).toContainEqual(["eq", "created_by", "user-1"]);
    expect(revalidatePath).toHaveBeenCalledWith("/templates", "layout");
  });
  it("0 рядків (не автор / уже видалено): помилка без redirect", async () => {
    result = { data: [], error: null };
    const r = await deleteTemplate(ID);
    expect(r.ok).toBe(false);
    expect(redirect).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });
  it("помилка БД і некоректний id", async () => {
    result = { data: null, error: { code: "XX" } };
    expect((await deleteTemplate(ID)).message).toMatch(/видалити/);
    calls = [];
    expect((await deleteTemplate("x")).ok).toBe(false);
    expect(calls).toHaveLength(0);
  });
});
