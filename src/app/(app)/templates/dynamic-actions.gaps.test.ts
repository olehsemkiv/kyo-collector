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
let rpcResult: { data: unknown; error: { code?: string; message?: string; details?: string } | null };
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
let getTemplateIds: string[];
vi.mock("@/lib/templates/queries", () => ({
  getTemplate: async (id: string) => {
    getTemplateIds.push(id);
    return template;
  },
}));

let ruleRes: { items: unknown[]; matchedTotal: number; error: boolean };
let ruleOwners: string[];
vi.mock("@/lib/templates/rule-queries", () => ({
  listRuleItems: async (_rule: unknown, owner: string) => {
    ruleOwners.push(owner);
    return ruleRes;
  },
}));

import { freezeTemplate, saveDynamicTemplate } from "./dynamic-actions";

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const ID = "11111111-1111-4111-8111-111111111111";
const G = uuid(1);
const A = uuid(10);
const X = uuid(20);
const Y = uuid(21);
const POB = uuid(30);
const JP = uuid(31);
const RULE = {
  groupId: G,
  memberIds: [] as string[],
  albumMode: "all",
  albumIds: [] as string[],
  albumNone: false,
  excludeAlbumIds: [] as string[],
  excludeAlbumNone: false,
  tagIds: [] as string[],
  excludeTagIds: [] as string[],
};
const pl = (rule: Record<string, unknown> = {}, top: Record<string, unknown> = {}) => ({
  title: "T",
  description: "",
  rule: { ...RULE, ...rule },
  ...top,
});

const card = (n: number, albumId: string | null, title = "Love Dive") => ({
  card_id: uuid(1000 + n),
  caption: `c${n}`,
  image_path: "p",
  group_id: G,
  group_name: "IVE",
  group_kind: "group",
  member_id: null,
  member_name: null,
  album_id: albumId,
  album_title: albumId ? title : null,
  status: null,
  member_ids: [],
  member_names: null,
  album_year: albumId ? 2024 : null,
  album_release_date: null,
  album_cover_path: null,
  matched_total: 1,
});

beforeEach(() => {
  rpcCalls = [];
  getTemplateIds = [];
  ruleOwners = [];
  revalidatePath.mockReset();
  redirect.mockClear();
  rpcResult = { data: ID, error: null };
  template = { created_by: "user-1", kind: "dynamic", rule: RULE, title: "T", description: null };
  ruleRes = { items: [card(1, X)], matchedTotal: 1, error: false };
});

describe("saveDynamicTemplate: валідація payload (прогалини)", () => {
  it("null / рядок / масив / зайве поле -> відмова без RPC", async () => {
    for (const p of [null, "x", [], pl({}, { created_by: "other" })]) {
      const r = await saveDynamicTemplate(null, p);
      expect(r.ok).toBe(false);
    }
    expect(rpcCalls).toHaveLength(0);
  });

  it("перетин включених і виключених тегів -> відмова без RPC і revalidate", async () => {
    const r = await saveDynamicTemplate(null, pl({ tagIds: [POB], excludeTagIds: [POB, JP] }));
    expect(r.ok).toBe(false);
    expect(rpcCalls).toHaveLength(0);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("не-uuid в будь-якому списку правила -> без RPC", async () => {
    for (const key of ["memberIds", "albumIds", "excludeAlbumIds", "tagIds", "excludeTagIds"]) {
      const r = await saveDynamicTemplate(null, pl({ [key]: ["not-a-uuid"] }));
      expect(r.ok, key).toBe(false);
    }
    expect(rpcCalls).toHaveLength(0);
  });

  it("«Лише вибрані» без жодного альбому -> повідомлення про вибір, без RPC", async () => {
    const r = await saveDynamicTemplate(null, pl({ albumMode: "only" }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/альбом/i);
    expect(rpcCalls).toHaveLength(0);
  });

  it("включені й виключені альбоми одночасно: у RPC потрапляє лише список активного режиму", async () => {
    await saveDynamicTemplate(
      null,
      pl({ albumMode: "all", albumIds: [X], albumNone: true, excludeAlbumIds: [Y], excludeAlbumNone: true }),
    );
    expect(rpcCalls).toHaveLength(1);
    expect(rpcCalls[0][1]).toMatchObject({
      p_album_ids: [],
      p_album_none: false,
      p_exclude_album_ids: [Y],
      p_exclude_album_none: true,
    });
  });

  it("«Інше» + «крім альбомів»: режим only з none не передає виключень", async () => {
    await saveDynamicTemplate(null, pl({ albumMode: "only", albumNone: true, excludeAlbumIds: [Y] }));
    expect(rpcCalls[0][1]).toMatchObject({
      p_album_ids: [],
      p_album_none: true,
      p_exclude_album_ids: [],
      p_exclude_album_none: false,
    });
  });

  it("великі літери uuid нормалізуються до нижнього регістру й у p_id, й у списках", async () => {
    await saveDynamicTemplate(ID.toUpperCase(), pl({ memberIds: [A.toUpperCase()], tagIds: [POB.toUpperCase()] }));
    expect(rpcCalls[0][1]).toMatchObject({ p_id: ID, p_member_ids: [A], p_tag_ids: [POB] });
  });

  it("дублікати прибираються, масиви не стають null", async () => {
    await saveDynamicTemplate(null, pl({ memberIds: [A, A], excludeTagIds: [JP, JP] }));
    const args = rpcCalls[0][1];
    expect(args.p_member_ids).toEqual([A]);
    expect(args.p_exclude_tag_ids).toEqual([JP]);
    for (const k of ["p_member_ids", "p_album_ids", "p_exclude_album_ids", "p_tag_ids", "p_exclude_tag_ids"]) {
      expect(Array.isArray(args[k]), k).toBe(true);
    }
  });

  it("не передає в RPC зайвих параметрів (created_by, kind тощо)", async () => {
    await saveDynamicTemplate(null, pl());
    expect(Object.keys(rpcCalls[0][1]).sort()).toEqual(
      [
        "p_album_ids",
        "p_album_none",
        "p_description",
        "p_exclude_album_ids",
        "p_exclude_album_none",
        "p_exclude_tag_ids",
        "p_group_id",
        "p_id",
        "p_member_ids",
        "p_tag_ids",
        "p_title",
      ].sort(),
    );
  });
});

describe("saveDynamicTemplate: помилки БД -> повідомлення", () => {
  const run = async (error: { code?: string; message?: string }) => {
    rpcResult = { data: null, error };
    const r = await saveDynamicTemplate(null, pl());
    expect(revalidatePath).not.toHaveBeenCalled();
    return r.ok ? "" : r.message;
  };

  it("bad_ref / solo / not_found (чужий автор) / kind_mismatch / dynamic_sections / check 23514 / невідома", async () => {
    expect(await run({ code: "23503", message: "kyo:template_rule_bad_ref" })).toMatch(/видалене з каталогу/);
    expect(await run({ code: "23514", message: "kyo:template_rule_solo_members" })).toMatch(/соло/);
    expect(await run({ code: "42501", message: "kyo:template_not_found" })).toMatch(/Немає прав/);
    expect(await run({ code: "23514", message: "kyo:template_kind_mismatch" })).toMatch(/Тип темплейту/);
    expect(await run({ code: "23514", message: "kyo:template_dynamic_sections" })).toMatch(/Тип темплейту/);
    expect(await run({ code: "23514", message: 'violates check constraint "templates_rule_tags_check"' })).toBe("Некоректні дані");
    expect(await run({ code: "XX000", message: "boom" })).toMatch(/Не вдалося зберегти/);
  });

  it("RLS 42501 без kyo-тексту (чужий темплейт) теж дає «Немає прав»", async () => {
    expect(await run({ code: "42501", message: "new row violates row-level security policy" })).toMatch(/Немає прав/);
  });

  it("помилка не розкриває сирий текст БД", async () => {
    const m = await run({ code: "XX000", message: "relation public.templates secret detail" });
    expect(m).not.toMatch(/secret|public\.templates/);
  });

  it("RPC без помилки, але data не рядок -> помилка, без revalidate", async () => {
    for (const data of [null, undefined, 5, { id: ID }]) {
      rpcResult = { data, error: null };
      const r = await saveDynamicTemplate(null, pl());
      expect(r.ok, String(data)).toBe(false);
    }
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("повертає id, який дав RPC (а не той, що прийшов від клієнта)", async () => {
    rpcResult = { data: uuid(555), error: null };
    const r = await saveDynamicTemplate(ID, pl());
    expect(r).toEqual({ ok: true, id: uuid(555) });
  });
});

describe("freezeTemplate (прогалини)", () => {
  const NONE = Symbol("none");
  const run = (id: unknown = ID) => {
    const f = new FormData();
    if (id !== NONE) f.set("templateId", id as string);
    return freezeTemplate({ message: null }, f);
  };

  it("немає поля templateId / File замість рядка -> «Некоректний темплейт»", async () => {
    expect((await run(NONE)).message).toBe("Некоректний темплейт");
    const f = new FormData();
    f.set("templateId", new Blob(["x"]), "x.txt");
    expect((await freezeTemplate({ message: null }, f)).message).toBe("Некоректний темплейт");
    expect(getTemplateIds).toHaveLength(0);
  });

  it("верхній регістр id нормалізується, getTemplate і RPC отримують нижній", async () => {
    await expect(run(ID.toUpperCase())).rejects.toThrow("NEXT_REDIRECT");
    expect(getTemplateIds).toEqual([ID]);
    expect(rpcCalls[0][1]).toMatchObject({ p_id: ID });
  });

  it("чужий динамічний темплейт: відмова до читання карток і RPC (кольори/правило чужого не тягнуться)", async () => {
    template = { created_by: "friend", kind: "dynamic", rule: RULE, title: "T", description: null };
    expect((await run()).message).toMatch(/Немає прав/);
    expect(ruleOwners).toHaveLength(0);
    expect(rpcCalls).toHaveLength(0);
    expect(redirect).not.toHaveBeenCalled();
  });

  it("чужий звичайний темплейт теж -> «Немає прав», а не «Тип змінився» (не розкриваємо тип чужого)", async () => {
    template = { created_by: "friend", kind: "manual", rule: null, title: "T", description: null };
    expect((await run()).message).toMatch(/Немає прав/);
  });

  it("dynamic без rule (пошкоджений рядок) -> «Тип темплейту змінився», без RPC", async () => {
    template = { created_by: "user-1", kind: "dynamic", rule: null, title: "T", description: null };
    expect((await run()).message).toMatch(/Тип темплейту змінився/);
    expect(rpcCalls).toHaveLength(0);
  });

  it("картки читаються за колекцією автора (user.id), а не за id темплейту", async () => {
    await expect(run()).rejects.toThrow("NEXT_REDIRECT");
    expect(ruleOwners).toEqual(["user-1"]);
  });

  it("рівно 1000 карток (matchedTotal = 1000) дозволено", async () => {
    const items = Array.from({ length: 10 }, (_, a) =>
      Array.from({ length: 100 }, (_, i) => card(a * 100 + i, uuid(5000 + a), `Alb ${a}`)),
    ).flat();
    ruleRes = { items, matchedTotal: 1000, error: false };
    await expect(run()).rejects.toThrow("NEXT_REDIRECT");
    expect(rpcCalls[0][0]).toBe("freeze_template");
    const sections = (rpcCalls[0][1] as { p_sections: unknown[] }).p_sections;
    expect(sections).toHaveLength(10);
  });

  it("matchedTotal 1000, але список обрізано/більший за 1000 -> відмова без RPC", async () => {
    ruleRes = { items: Array.from({ length: 1001 }, (_, i) => card(i, X)), matchedTotal: 1000, error: false };
    expect((await run()).message).toMatch(/1000 карток/);
    expect(rpcCalls).toHaveLength(0);
  });

  it("matchedTotal > 1000 при обрізаному списку (1000 карток у items) -> відмова: знімок був би неповним", async () => {
    ruleRes = { items: Array.from({ length: 1000 }, (_, i) => card(i, uuid(6000 + (i % 10)))), matchedTotal: 1200, error: false };
    expect((await run()).message).toMatch(/50 розділів і 1000 карток/);
    expect(rpcCalls).toHaveLength(0);
  });

  it("51 розділ (51 альбом) -> відмова з поясненням, без RPC", async () => {
    const items = Array.from({ length: 51 }, (_, i) => card(i, uuid(7000 + i), `Alb ${i}`));
    ruleRes = { items, matchedTotal: 51, error: false };
    expect((await run()).message).toMatch(/50 розділів/);
    expect(rpcCalls).toHaveLength(0);
  });

  it("альбом на 101 картку ділиться на (1)/(2) у payload RPC", async () => {
    ruleRes = { items: Array.from({ length: 101 }, (_, i) => card(i, X)), matchedTotal: 101, error: false };
    await expect(run()).rejects.toThrow("NEXT_REDIRECT");
    const sections = (rpcCalls[0][1] as { p_sections: { title: string; card_ids: string[] }[] }).p_sections;
    expect(sections.map((s) => [s.title, s.card_ids.length])).toEqual([
      ["Love Dive (1)", 100],
      ["Love Dive (2)", 1],
    ]);
  });

  it("порожній результат: заморожується в темплейт без розділів (немає падіння), redirect", async () => {
    ruleRes = { items: [], matchedTotal: 0, error: false };
    await expect(run()).rejects.toThrow("NEXT_REDIRECT");
    expect((rpcCalls[0][1] as { p_sections: unknown[] }).p_sections).toEqual([]);
  });

  it("помилки RPC: too_big -> текст заморожування; kind -> «Тип змінився»; сирий текст не показується", async () => {
    rpcResult = { data: null, error: { code: "23514", message: "kyo:template_too_big" } };
    expect((await run()).message).toMatch(/50 розділів і 1000 карток/);
    rpcResult = { data: null, error: { code: "23514", message: "kyo:template_kind_mismatch" } };
    expect((await run()).message).toMatch(/Тип темплейту/);
    rpcResult = { data: null, error: { code: "XX000", message: "secret" } };
    const m = (await run()).message;
    expect(m).toMatch(/Не вдалося заморозити/);
    expect(m).not.toMatch(/secret/);
    expect(revalidatePath).not.toHaveBeenCalled();
    expect(redirect).not.toHaveBeenCalled();
  });

  it("назва й опис темплейту передаються з БД, а не з форми: у RPC лише p_id і p_sections", async () => {
    await expect(run()).rejects.toThrow("NEXT_REDIRECT");
    expect(Object.keys(rpcCalls[0][1]).sort()).toEqual(["p_id", "p_sections"]);
  });

  it("revalidate викликається до redirect", async () => {
    const order: string[] = [];
    revalidatePath.mockImplementation(() => order.push("revalidate"));
    redirect.mockImplementationOnce((u: string) => {
      order.push("redirect");
      throw new Error(`NEXT_REDIRECT:${u}`);
    });
    await expect(run()).rejects.toThrow("NEXT_REDIRECT");
    expect(order[0]).toBe("revalidate");
    expect(order[order.length - 1]).toBe("redirect");
  });
});
