import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...a: unknown[]) => revalidatePath(...a) }));
const redirect = vi.fn((url: string) => {
  throw new Error(`NEXT_REDIRECT:${url}`);
});
vi.mock("next/navigation", () => ({ redirect: (u: string) => redirect(u) }));
vi.mock("@/lib/auth/dal", () => ({ requireUser: async () => ({ id: "user-1" }) }));

let rpcCalls: [string, Record<string, unknown>][];
let rpcResult: { data: unknown; error: { code?: string; message?: string } | null };
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    rpc: async (fn: string, args: Record<string, unknown>) => {
      rpcCalls.push([fn, args]);
      return rpcResult;
    },
  }),
}));

type Tpl = { created_by: string; kind: string; rule: unknown; title: string; description: string | null } | null;
let template: Tpl;
vi.mock("@/lib/templates/queries", () => ({ getTemplate: async () => template }));

let ruleRes: { items: unknown[]; matchedTotal: number; error: boolean };
vi.mock("@/lib/templates/rule-queries", () => ({ listRuleItems: async () => ruleRes }));

import { freezeTemplate, saveDynamicTemplate } from "./dynamic-actions";

const ID = "11111111-1111-4111-8111-111111111111";
const G = "22222222-2222-4222-8222-222222222222";
const A1 = "33333333-3333-4333-8333-333333333333";
const RULE = {
  groupId: G,
  memberIds: [],
  albumMode: "all",
  albumIds: [],
  albumNone: false,
  excludeAlbumIds: [],
  excludeAlbumNone: false,
  tagIds: [],
  excludeTagIds: [],
};
const payload = { title: "  IVE POB ", description: "", rule: RULE };

const fd = (id: string) => {
  const f = new FormData();
  f.set("templateId", id);
  return f;
};
const cardItem = (n: number, albumId: string | null) => ({
  card_id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  caption: `c${n}`,
  image_path: "p",
  group_id: G,
  group_name: "IVE",
  group_kind: "group",
  member_id: null,
  member_name: null,
  album_id: albumId,
  album_title: albumId ? "Love Dive" : null,
  status: null,
  member_ids: [],
  member_names: null,
  album_year: albumId ? 2024 : null,
  album_release_date: null,
  album_cover_path: null,
  matched_total: 2,
});

beforeEach(() => {
  rpcCalls = [];
  revalidatePath.mockReset();
  redirect.mockClear();
  rpcResult = { data: ID, error: null };
  template = { created_by: "user-1", kind: "dynamic", rule: RULE, title: "T", description: null };
  ruleRes = { items: [cardItem(1, A1), cardItem(2, null)], matchedTotal: 2, error: false };
});

describe("saveDynamicTemplate", () => {
  it("невалідний payload: без RPC і revalidate", async () => {
    const r = await saveDynamicTemplate(null, { title: "", rule: RULE });
    expect(r.ok).toBe(false);
    expect(rpcCalls).toHaveLength(0);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("не-uuid id -> відмова без RPC", async () => {
    const r = await saveDynamicTemplate("x'; drop", payload);
    expect(r).toEqual({ ok: false, message: "Некоректний темплейт" });
    expect(rpcCalls).toHaveLength(0);
  });

  it("ін'єкційний рядок у правилі відкидається", async () => {
    const r = await saveDynamicTemplate(null, { ...payload, rule: { ...RULE, groupId: `${G},x.is.null` } });
    expect(r.ok).toBe(false);
    expect(rpcCalls).toHaveLength(0);
  });

  it("успіх: save_dynamic_template з нормалізованими аргументами, revalidate", async () => {
    const r = await saveDynamicTemplate(null, payload);
    expect(r).toEqual({ ok: true, id: ID });
    expect(rpcCalls).toHaveLength(1);
    expect(rpcCalls[0][0]).toBe("save_dynamic_template");
    expect(rpcCalls[0][1]).toMatchObject({
      p_id: null,
      p_title: "IVE POB",
      p_description: null,
      p_group_id: G,
      p_member_ids: [],
      p_exclude_album_ids: [],
    });
    expect(revalidatePath).toHaveBeenCalled();
  });

  it("помилка БД: зрозуміле повідомлення, без revalidate", async () => {
    rpcResult = { data: null, error: { code: "23514", message: "kyo:template_too_big" } };
    const r = await saveDynamicTemplate(ID, payload);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/понад 1000 карток/);
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

describe("freezeTemplate", () => {
  const run = (id = ID) => freezeTemplate({ message: null }, fd(id));

  it("не-uuid -> помилка без RPC", async () => {
    expect(await run("zzz")).toEqual({ message: "Некоректний темплейт" });
    expect(rpcCalls).toHaveLength(0);
  });

  it("темплейту немає або чужий -> «Немає прав»", async () => {
    template = null;
    expect((await run()).message).toMatch(/Немає прав/);
    template = { created_by: "other", kind: "dynamic", rule: RULE, title: "T", description: null };
    expect((await run()).message).toMatch(/Немає прав/);
    expect(rpcCalls).toHaveLength(0);
  });

  it("не динамічний -> «Тип темплейту змінився»", async () => {
    template = { created_by: "user-1", kind: "manual", rule: null, title: "T", description: null };
    expect((await run()).message).toMatch(/Тип темплейту змінився/);
    expect(rpcCalls).toHaveLength(0);
  });

  it("помилка читання карток -> помилка без RPC", async () => {
    ruleRes = { items: [], matchedTotal: 0, error: true };
    expect((await run()).message).toMatch(/заморозити/);
    expect(rpcCalls).toHaveLength(0);
  });

  it("понад 1000 карток -> відмова без RPC", async () => {
    ruleRes = { ...ruleRes, matchedTotal: 1001 };
    expect((await run()).message).toMatch(/50 розділів і 1000 карток/);
    expect(rpcCalls).toHaveLength(0);
  });

  it("успіх: freeze_template з розділами за альбомами, revalidate, redirect на темплейт", async () => {
    await expect(run()).rejects.toThrow(`NEXT_REDIRECT:/templates/${ID}`);
    expect(rpcCalls).toHaveLength(1);
    expect(rpcCalls[0][0]).toBe("freeze_template");
    expect(rpcCalls[0][1]).toEqual({
      p_id: ID,
      p_sections: [
        { title: "Love Dive", album_id: A1, card_ids: [expect.any(String)] },
        { title: "Інше", album_id: null, card_ids: [expect.any(String)] },
      ],
    });
    expect(revalidatePath).toHaveBeenCalled();
  });

  it("помилка RPC: повідомлення, без redirect і revalidate", async () => {
    rpcResult = { data: null, error: { code: "42501", message: "kyo:template_not_found" } };
    expect((await run()).message).toMatch(/Немає прав/);
    expect(redirect).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
