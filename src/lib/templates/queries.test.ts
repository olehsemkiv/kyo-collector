import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

type Call = [string, ...unknown[]];
let calls: Call[];
let result: { data: unknown; error: unknown };

function builder() {
  const b: Record<string, unknown> = {};
  for (const m of ["select", "eq", "order", "maybeSingle"]) {
    b[m] = (...args: unknown[]) => {
      calls.push([m, ...args]);
      return m === "maybeSingle" ? Promise.resolve(result) : b;
    };
  }
  return b;
}
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    rpc: (fn: string, args: unknown) => {
      calls.push(["rpc", fn, args]);
      return Promise.resolve(result);
    },
    from: (t: string) => {
      calls.push(["from", t]);
      return builder();
    },
  }),
}));

import { getTemplate, listTemplateItems, listTemplates } from "./queries";

const ID = "11111111-1111-4111-8111-111111111111";
const OWNER = "22222222-2222-4222-8222-222222222222";

beforeEach(() => {
  calls = [];
  vi.spyOn(console, "error").mockImplementation(() => {});
  result = { data: [], error: null };
});

describe("listTemplates", () => {
  it("викликає rpc template_list з p_owner і p_scope", async () => {
    await listTemplates(OWNER, "mine");
    expect(calls).toContainEqual(["rpc", "template_list", { p_owner: OWNER, p_scope: "mine" }]);
    calls = [];
    await listTemplates(OWNER, "all");
    expect(calls).toContainEqual(["rpc", "template_list", { p_owner: OWNER, p_scope: "all" }]);
  });

  it("з templateId передає p_template_id", async () => {
    await listTemplates(OWNER, "all", ID);
    expect(calls).toContainEqual([
      "rpc",
      "template_list",
      { p_owner: OWNER, p_scope: "all", p_template_id: ID },
    ]);
  });

  it("повертає рядки як є", async () => {
    result = { data: [{ id: "t1", title: "T" }], error: null };
    const r = await listTemplates("o-map", "all");
    expect(r).toEqual({ items: [{ id: "t1", title: "T" }], error: false });
  });

  it("data null -> порожній список без помилки", async () => {
    result = { data: null, error: null };
    expect(await listTemplates("o-null", "all")).toEqual({ items: [], error: false });
  });

  it("помилка БД -> error: true, порожній список", async () => {
    result = { data: null, error: { message: "boom" } };
    expect(await listTemplates("o-err", "mine")).toEqual({ items: [], error: true });
  });
});

describe("listTemplateItems", () => {
  it("викликає rpc template_items з p_template_id і p_owner", async () => {
    await listTemplateItems(ID, OWNER);
    expect(calls).toContainEqual(["rpc", "template_items", { p_template_id: ID, p_owner: OWNER }]);
  });

  it("мапінг і помилки", async () => {
    result = { data: [{ card_id: "c1", status: null }], error: null };
    expect(await listTemplateItems("t-map", OWNER)).toEqual({
      items: [{ card_id: "c1", status: null }],
      error: false,
    });
    result = { data: null, error: { message: "x" } };
    expect(await listTemplateItems("t-err", OWNER)).toEqual({ items: [], error: true });
  });
});

describe("getTemplate", () => {
  const author = { id: "a", username: "ann", display_name: "Ann", avatar_url: null };
  const raw = (over: Record<string, unknown> = {}) => ({
    id: ID,
    title: "T",
    description: null,
    created_by: "a",
    updated_at: "2026-01-01",
    author,
    sections: [{ id: "s", title: "S", position: 1, album: null }],
    ...over,
  });

  it("запитує templates за id, сортує розділи за position", async () => {
    result = { data: raw(), error: null };
    await getTemplate("g-q");
    expect(calls).toContainEqual(["from", "templates"]);
    expect(calls).toContainEqual(["eq", "id", "g-q"]);
    expect(calls).toContainEqual(["order", "position", { referencedTable: "template_sections" }]);
  });

  it("мапить деталі", async () => {
    result = { data: raw(), error: null };
    const t = await getTemplate("g-map");
    expect(t).toMatchObject({ id: ID, title: "T", author, sections: [{ id: "s" }] });
  });

  it("sections null -> []", async () => {
    result = { data: raw({ sections: null }), error: null };
    expect((await getTemplate("g-sec"))!.sections).toEqual([]);
  });

  it("немає рядка або автора (прихований RLS) -> null", async () => {
    result = { data: null, error: null };
    expect(await getTemplate("g-none")).toBeNull();
    result = { data: raw({ author: null }), error: null };
    expect(await getTemplate("g-noauth")).toBeNull();
  });

  it("помилка БД кидає (а не 404)", async () => {
    result = { data: null, error: { message: "x" } };
    await expect(getTemplate("g-err")).rejects.toThrow();
  });
});
