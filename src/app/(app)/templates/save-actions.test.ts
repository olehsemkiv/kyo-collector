import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...a: unknown[]) => revalidatePath(...a) }));
vi.mock("@/lib/auth/dal", () => ({ requireUser: async () => ({ id: "user-1" }) }));

let calls: unknown[][];
let result: { data: unknown; error: { code?: string; message?: string } | null };
function builder() {
  const b: Record<string, unknown> = {};
  for (const m of ["insert", "delete", "eq", "select"]) {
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

import { addTemplateToMine, removeTemplateFromMine } from "./save-actions";

const ID = "11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  calls = [];
  revalidatePath.mockReset();
  result = { data: null, error: null };
});

describe("addTemplateToMine", () => {
  it("некоректний id: без запиту і revalidate", async () => {
    const r = await addTemplateToMine("nope");
    expect(r).toEqual({ ok: false, message: "Некоректний темплейт" });
    expect(calls).toHaveLength(0);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("успіх: insert лише template_id (user_id з auth.uid()), revalidate трьох шляхів", async () => {
    expect(await addTemplateToMine(ID)).toEqual({ ok: true, saved: true });
    expect(calls).toContainEqual(["from", "template_saves"]);
    expect(calls).toContainEqual(["insert", { template_id: ID }]);
    expect(revalidatePath).toHaveBeenCalledWith("/templates", "layout");
    expect(revalidatePath).toHaveBeenCalledWith("/u/[username]/templates", "layout");
    expect(revalidatePath).toHaveBeenCalledWith("/catalog/templates");
  });

  it("дубль 23505 (уже в моїх) — успіх", async () => {
    result = { data: null, error: { code: "23505" } };
    expect(await addTemplateToMine(ID)).toEqual({ ok: true, saved: true });
  });

  it("мапінг помилок: видалено, свій, загальна; без revalidate", async () => {
    result = { data: null, error: { code: "23503", message: 'violates "template_saves_template_fkey"' } };
    expect(await addTemplateToMine(ID)).toEqual({ ok: false, message: "Темплейт видалено" });
    result = { data: null, error: { code: "42501" } };
    expect(await addTemplateToMine(ID)).toEqual({ ok: false, message: "Це ваш темплейт" });
    result = { data: null, error: { code: "XX000" } };
    expect(await addTemplateToMine(ID)).toEqual({
      ok: false,
      message: "Не вдалося додати. Спробуйте ще раз.",
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

describe("removeTemplateFromMine", () => {
  it("некоректний id: без запиту", async () => {
    const r = await removeTemplateFromMine("");
    expect(r.ok).toBe(false);
    expect(calls).toHaveLength(0);
  });

  it("успіх: delete з фільтром user_id і template_id, revalidate", async () => {
    expect(await removeTemplateFromMine(ID)).toEqual({ ok: true, saved: false });
    expect(calls).toContainEqual(["from", "template_saves"]);
    expect(calls).toContainEqual(["eq", "user_id", "user-1"]);
    expect(calls).toContainEqual(["eq", "template_id", ID]);
    expect(revalidatePath).toHaveBeenCalledWith("/templates", "layout");
  });

  it("0 рядків теж успіх (ідемпотентно)", async () => {
    result = { data: [], error: null };
    expect((await removeTemplateFromMine(ID)).ok).toBe(true);
  });

  it("помилка БД -> повідомлення, без revalidate", async () => {
    result = { data: null, error: { code: "XX000" } };
    expect(await removeTemplateFromMine(ID)).toEqual({
      ok: false,
      message: "Не вдалося прибрати. Спробуйте ще раз.",
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
