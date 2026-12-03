import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...a: unknown[]) => revalidatePath(...a) }));
vi.mock("@/lib/auth/dal", () => ({ requireUser: async () => ({ id: "user-1" }) }));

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

import { setCardFeatured } from "./collection-actions";
import { NOT_FOUND_OR_FORBIDDEN } from "@/lib/cards/errors";

const ID = "11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  calls = [];
  revalidatePath.mockReset();
  result = { data: [{ card_id: ID, featured_at: "2026-01-01T00:00:00Z" }], error: null };
});

describe("setCardFeatured", () => {
  it("некоректний id: без запиту до БД", async () => {
    const r = await setCardFeatured("nope", true);
    expect(r.ok).toBe(false);
    expect(calls).toHaveLength(0);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("успіх: фільтр за user_id і card_id, ставить час, revalidate", async () => {
    const r = await setCardFeatured(ID, true);
    expect(r).toEqual({ ok: true, featured: true });
    expect(calls).toContainEqual(["from", "collection_items"]);
    expect(calls).toContainEqual(["eq", "user_id", "user-1"]);
    expect(calls).toContainEqual(["eq", "card_id", ID]);
    const upd = calls.find((c) => c[0] === "update")![1] as { featured_at: string | null };
    expect(typeof upd.featured_at).toBe("string");
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  });

  it("зняття: надсилає featured_at null, повертає featured:false", async () => {
    result = { data: [{ card_id: ID, featured_at: null }], error: null };
    const r = await setCardFeatured(ID, false);
    expect(r).toEqual({ ok: true, featured: false });
    expect(calls.find((c) => c[0] === "update")![1]).toEqual({ featured_at: null });
  });

  it("0 рядків (чужа/відсутня картка) -> помилка, без revalidate", async () => {
    result = { data: [], error: null };
    expect(await setCardFeatured(ID, true)).toEqual({ ok: false, message: NOT_FOUND_OR_FORBIDDEN });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("data null -> помилка", async () => {
    result = { data: null, error: null };
    expect((await setCardFeatured(ID, true)).ok).toBe(false);
  });

  it("kyo:featured_limit", async () => {
    result = { data: null, error: { code: "23514", message: "kyo:featured_limit" } };
    expect(await setCardFeatured(ID, true)).toEqual({
      ok: false,
      message: "У вітрині вже 12 карток. Спершу приберіть одну",
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("kyo:featured_not_have", async () => {
    result = { data: null, error: { code: "23514", message: "kyo:featured_not_have" } };
    expect(await setCardFeatured(ID, true)).toEqual({
      ok: false,
      message: "У вітрину можна додати лише картку «В наявності»",
    });
  });
});
