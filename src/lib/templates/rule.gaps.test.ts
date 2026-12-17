import { describe, expect, it } from "vitest";
import {
  albumSelection,
  describeRuleChips,
  emptyRule,
  ruleFormFromTemplate,
  ruleFromRow,
  ruleToRpcArgs,
  ruleWarnings,
  setAlbumMode,
  setAlbumSelection,
  setExcludeTags,
  setIncludeTags,
  TEMPLATE_RULE_LIMITS,
  validateDynamicPayload,
  validateRule,
  type RuleCatalog,
  type TemplateRule,
} from "./rule";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const G = id(1);
const A = id(10);
const X = id(20);
const Y = id(21);
const POB = id(30);
const JP = id(31);

const CATALOG: RuleCatalog = {
  groups: [{ id: G, name: "IVE" }],
  members: [{ id: A, name: "Gaeul", group_id: G }],
  albums: [{ id: X, title: "Love Dive", group_id: G, year: 2024 }],
  tags: [{ id: POB, name: "POB" }],
};

const rule = (over: Partial<TemplateRule> = {}): TemplateRule => ({ ...emptyRule(), groupId: G, ...over });
const payload = (r: Record<string, unknown>, top: Record<string, unknown> = {}) => ({
  title: "T",
  description: "",
  rule: { ...rule(), ...r },
  ...top,
});

describe("validateDynamicPayload: прогалини", () => {
  it("не-об'єкт, null, масив, рядок -> помилка без винятку", () => {
    for (const raw of [null, undefined, [], "x", 5, true]) {
      expect(validateDynamicPayload(raw).ok, String(raw)).toBe(false);
    }
  });

  it("немає rule / rule = null / rule = масив", () => {
    expect(validateDynamicPayload({ title: "T", description: "" }).ok).toBe(false);
    expect(validateDynamicPayload({ title: "T", description: "", rule: null }).ok).toBe(false);
    expect(validateDynamicPayload({ title: "T", description: "", rule: [] }).ok).toBe(false);
  });

  it("зайве поле верхнього рівня відхиляється (createdBy тощо)", () => {
    const v = validateDynamicPayload(payload({}, { created_by: "x", kind: "manual" }));
    expect(v.ok).toBe(false);
  });

  it("відсутній обов'язковий ключ правила (tagIds) -> помилка, а не мовчазний []", () => {
    const r: Record<string, unknown> = { ...rule() };
    delete r.tagIds;
    expect(validateDynamicPayload({ title: "T", description: "", rule: r }).ok).toBe(false);
  });

  it("елементи масиву не рядки: число, null, вкладений масив, об'єкт", () => {
    for (const bad of [5, null, [G], { a: 1 }, undefined]) {
      expect(validateDynamicPayload(payload({ memberIds: [bad] })).ok, JSON.stringify(bad)).toBe(false);
      expect(validateDynamicPayload(payload({ excludeTagIds: [bad] })).ok, JSON.stringify(bad)).toBe(false);
    }
  });

  it("uuid з пробілом, переносом рядка, SQL-ін'єкцією, фігурними дужками відхиляються в кожному списку", () => {
    const evil = [`${A} `, `${A}\n`, `${A}'; drop table cards;--`, `{${A}}`, `${A},${A}`, "", "null"];
    for (const e of evil) {
      for (const key of ["memberIds", "albumIds", "excludeAlbumIds", "tagIds", "excludeTagIds"]) {
        expect(validateDynamicPayload(payload({ [key]: [e] })).ok, `${key}:${JSON.stringify(e)}`).toBe(false);
      }
      expect(validateDynamicPayload(payload({ groupId: e })).ok, `groupId:${JSON.stringify(e)}`).toBe(false);
    }
  });

  it("порожній groupId -> «Оберіть гурт»", () => {
    const v = validateDynamicPayload(payload({ groupId: "" }));
    expect(v).toEqual({ ok: false, errors: expect.arrayContaining(["Оберіть гурт"]) });
  });

  it("включені й виключені альбоми одночасно (режим all): включення відкидаються, у RPC йде лише виключення", () => {
    const v = validateDynamicPayload(payload({ albumMode: "all", albumIds: [X], albumNone: true, excludeAlbumIds: [Y] }));
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    const a = ruleToRpcArgs(v.data.rule);
    expect(a.p_album_ids).toEqual([]);
    expect(a.p_album_none).toBe(false);
    expect(a.p_exclude_album_ids).toEqual([Y]);
  });

  it("включені й виключені альбоми одночасно (режим only): виключення відкидаються", () => {
    const v = validateDynamicPayload(
      payload({ albumMode: "only", albumIds: [X], excludeAlbumIds: [Y], excludeAlbumNone: true }),
    );
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    const a = ruleToRpcArgs(v.data.rule);
    expect(a.p_album_ids).toEqual([X]);
    expect(a.p_exclude_album_ids).toEqual([]);
    expect(a.p_exclude_album_none).toBe(false);
    // результат нормалізації не порушує check-обмеження БД (взаємовиключність)
    const incl = a.p_album_ids.length > 0 || a.p_album_none;
    const excl = a.p_exclude_album_ids.length > 0 || a.p_exclude_album_none;
    expect(incl && excl).toBe(false);
  });

  it("режим only лише з «Інше» — коректний; only з порожніми списками — ні", () => {
    expect(validateDynamicPayload(payload({ albumMode: "only", albumNone: true })).ok).toBe(true);
    expect(validateDynamicPayload(payload({ albumMode: "only" })).ok).toBe(false);
    // у режимі only прапорець excludeAlbumNone не рятує порожній вибір
    expect(validateDynamicPayload(payload({ albumMode: "only", excludeAlbumNone: true })).ok).toBe(false);
  });

  it("перетин включених і виключених тегів відхиляється, навіть якщо відрізняється регістр uuid", () => {
    expect(validateDynamicPayload(payload({ tagIds: [POB], excludeTagIds: [POB] })).ok).toBe(false);
    expect(
      validateDynamicPayload(payload({ tagIds: [POB.toUpperCase()], excludeTagIds: [POB] })).ok,
    ).toBe(false);
  });

  it("межі лімітів: рівно ліміт — ок, ліміт+1 — помилка (учасниці 50, альбоми 100, теги 20)", () => {
    const many = (n: number, from = 1000) => Array.from({ length: n }, (_, i) => id(from + i));
    const L = TEMPLATE_RULE_LIMITS;
    expect(validateDynamicPayload(payload({ memberIds: many(L.members) })).ok).toBe(true);
    expect(validateDynamicPayload(payload({ memberIds: many(L.members + 1) })).ok).toBe(false);
    expect(validateDynamicPayload(payload({ excludeAlbumIds: many(L.albums) })).ok).toBe(true);
    expect(validateDynamicPayload(payload({ excludeAlbumIds: many(L.albums + 1) })).ok).toBe(false);
    expect(validateDynamicPayload(payload({ albumMode: "only", albumIds: many(L.albums + 1) })).ok).toBe(false);
    expect(validateDynamicPayload(payload({ tagIds: many(L.tags) })).ok).toBe(true);
    expect(validateDynamicPayload(payload({ tagIds: many(L.tags + 1) })).ok).toBe(false);
    expect(validateDynamicPayload(payload({ excludeTagIds: many(L.tags + 1, 5000) })).ok).toBe(false);
  });

  it("дублікати не роздувають список понад ліміт (100 однакових = 1)", () => {
    const v = validateDynamicPayload(payload({ memberIds: Array(100).fill(A) }));
    expect(v.ok).toBe(true);
    if (v.ok) expect(v.data.rule.memberIds).toEqual([A]);
  });

  it("назва: порожня, лише пробіли, 101 символ, опис 501 символ", () => {
    expect(validateDynamicPayload(payload({}, { title: "" })).ok).toBe(false);
    expect(validateDynamicPayload(payload({}, { title: "   " })).ok).toBe(false);
    expect(validateDynamicPayload(payload({}, { title: "я".repeat(100) })).ok).toBe(true);
    expect(validateDynamicPayload(payload({}, { title: "я".repeat(101) })).ok).toBe(false);
    expect(validateDynamicPayload(payload({}, { description: "я".repeat(500) })).ok).toBe(true);
    expect(validateDynamicPayload(payload({}, { description: "я".repeat(501) })).ok).toBe(false);
  });

  it("не boolean в albumNone ('false' як рядок) відхиляється", () => {
    expect(validateDynamicPayload(payload({ albumNone: "false" })).ok).toBe(false);
    expect(validateDynamicPayload(payload({ excludeAlbumNone: 0 })).ok).toBe(false);
  });

  it("нормалізований результат завжди проходить validateRule і не містить обох режимів", () => {
    const v = validateDynamicPayload(
      payload({ memberIds: [A.toUpperCase()], excludeAlbumIds: [X], excludeAlbumNone: true, tagIds: [POB], excludeTagIds: [JP] }),
    );
    expect(v.ok).toBe(true);
    if (v.ok) expect(validateRule(v.data.rule)).toEqual([]);
  });
});

describe("validateRule: прогалини", () => {
  it("соло з учасницями — помилка лише коли відомо groupKind", () => {
    expect(validateRule(rule({ memberIds: [A] }), { groupKind: "solo" })).toHaveLength(1);
    expect(validateRule(rule({ memberIds: [A] }), { groupKind: "group" })).toEqual([]);
    expect(validateRule(rule({ memberIds: [A] }))).toEqual([]);
    expect(validateRule(rule(), { groupKind: "solo" })).toEqual([]);
  });

  it("ліміти: рівно межа — без помилок", () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => id(2000 + i));
    expect(validateRule(rule({ tagIds: many(20), excludeTagIds: many(20).map((_, i) => id(3000 + i)) }))).toEqual([]);
    expect(validateRule(rule({ albumMode: "only", albumIds: many(100) }))).toEqual([]);
    expect(validateRule(rule({ excludeAlbumIds: many(101) }))).not.toEqual([]);
  });
});

describe("стан форми: прогалини", () => {
  it("setAlbumMode: all -> only -> all зберігає вибір і не лишає обидва списки заповненими", () => {
    const start = rule({ excludeAlbumIds: [X], excludeAlbumNone: true });
    const only = setAlbumMode(start, "only");
    expect(only.albumIds).toEqual([X]);
    expect(only.albumNone).toBe(true);
    expect(only.excludeAlbumIds).toEqual([]);
    expect(only.excludeAlbumNone).toBe(false);
    const back = setAlbumMode(only, "all");
    expect(back).toEqual(start);
  });

  it("setAlbumSelection з дублікатами й лише «none»", () => {
    const r = setAlbumSelection(rule({ albumMode: "only" }), ["none", X, X]);
    expect(r.albumIds).toEqual([X]);
    expect(r.albumNone).toBe(true);
    expect(albumSelection(r)).toEqual(["none", X]);
    const r2 = setAlbumSelection(r, []);
    expect(r2.albumNone).toBe(false);
    expect(albumSelection(r2)).toEqual([]);
  });

  it("setAlbumSelection у режимі all не чіпає включення", () => {
    const r = setAlbumSelection(rule({ albumMode: "all" }), ["none", X]);
    expect(r.excludeAlbumNone).toBe(true);
    expect(r.excludeAlbumIds).toEqual([X]);
    expect(r.albumIds).toEqual([]);
    expect(r.albumNone).toBe(false);
  });

  it("setIncludeTags / setExcludeTags: перетин ніколи не лишається, дублікати прибираються", () => {
    let r = rule({ tagIds: [POB], excludeTagIds: [JP] });
    r = setExcludeTags(r, [POB, POB, JP]);
    expect(r.tagIds).toEqual([]);
    expect(r.excludeTagIds).toEqual([POB, JP]);
    r = setIncludeTags(r, [JP]);
    expect(r.excludeTagIds).toEqual([POB]);
    expect(r.tagIds.some((t) => r.excludeTagIds.includes(t))).toBe(false);
  });
});

describe("ruleFromRow / ruleToRpcArgs: прогалини", () => {
  it("рядок з обома списками альбомів (ручний SQL в обхід check) -> режим only, а args вимикають виключення", () => {
    const r = ruleFromRow({
      rule_group_id: G,
      rule_member_ids: [],
      rule_album_ids: [X],
      rule_album_none: false,
      rule_exclude_album_ids: [Y],
      rule_exclude_album_none: true,
      rule_tag_ids: [],
      rule_exclude_tag_ids: [],
    });
    expect(r.albumMode).toBe("only");
    const a = ruleToRpcArgs(r);
    expect(a.p_exclude_album_ids).toEqual([]);
    expect(a.p_exclude_album_none).toBe(false);
  });

  it("порожнє правило -> args з p_group_id null і порожніми масивами (не undefined)", () => {
    const a = ruleToRpcArgs(emptyRule());
    expect(a).toEqual({
      p_group_id: null,
      p_member_ids: [],
      p_album_ids: [],
      p_album_none: false,
      p_exclude_album_ids: [],
      p_exclude_album_none: false,
      p_tag_ids: [],
      p_exclude_tag_ids: [],
    });
  });
});

describe("ruleWarnings / ruleFormFromTemplate: прогалини", () => {
  it("видалена учасниця в include, тег exclude: роль збережена", () => {
    const w = ruleWarnings(rule({ memberIds: [id(99)], excludeTagIds: [id(98)] }), CATALOG);
    expect(w.missing).toEqual([
      { kind: "member", role: "include", id: id(99) },
      { kind: "tag", role: "exclude", id: id(98) },
    ]);
  });

  it("гурт видалений і тег видалений: попередження про обидва (теги не залежать від гурту)", () => {
    const w = ruleWarnings(rule({ groupId: id(77), tagIds: [id(98)] }), CATALOG);
    expect(w).toEqual({ groupMissing: true, missing: [{ kind: "tag", role: "include", id: id(98) }] });
  });

  it("ЗНАХІДКА: видалений гурт + видалений тег — форма лишає id видаленого тега у tagIds", () => {
    // Якщо тег теж видалено, редактор збереже «висяче» id і сервер відхилить його (bad_ref) при збереженні.
    const { state } = ruleFormFromTemplate(
      { title: "T", description: null, rule: rule({ groupId: id(77), tagIds: [id(98)], excludeTagIds: [POB] }) },
      CATALOG,
    );
    expect(state.rule.groupId).toBe("");
    expect(state.rule.tagIds, "видалений тег має бути прибраний зі стану форми").toEqual([]);
    expect(state.rule.excludeTagIds).toEqual([POB]);
  });

  it("видалені лише виключені альбоми: режим all лишається", () => {
    const { state, dropped } = ruleFormFromTemplate(
      { title: "T", description: "d", rule: rule({ excludeAlbumIds: [id(97), X] }) },
      CATALOG,
    );
    expect(state.rule.albumMode).toBe("all");
    expect(state.rule.excludeAlbumIds).toEqual([X]);
    expect(dropped.missing).toEqual([{ kind: "album", role: "exclude", id: id(97) }]);
  });

  it("«Лише вибрані» з видаленим альбомом, але з «Інше» — лишається only", () => {
    const { state } = ruleFormFromTemplate(
      { title: "T", description: null, rule: rule({ albumMode: "only", albumIds: [id(97)], albumNone: true }) },
      CATALOG,
    );
    expect(state.rule.albumMode).toBe("only");
    expect(state.rule.albumNone).toBe(true);
    expect(state.rule.albumIds).toEqual([]);
  });

  it("description null -> порожній рядок у формі", () => {
    const { state } = ruleFormFromTemplate({ title: "T", description: null, rule: rule() }, CATALOG);
    expect(state.description).toBe("");
  });
});

describe("describeRuleChips: прогалини", () => {
  it("«Усі альбоми» + крім «Інше» без виключених альбомів", () => {
    const labels = describeRuleChips(rule({ excludeAlbumNone: true }), CATALOG).map((c) => c.label);
    expect(labels).toEqual(["IVE", "Усі учасниці", "Усі альбоми", "крім Інше"]);
  });

  it("кілька видалених тегів дають кілька чипів «тег (видалено)»", () => {
    const chips = describeRuleChips(rule({ tagIds: [id(90), id(91)], excludeTagIds: [id(92)] }), CATALOG);
    expect(chips.filter((c) => c.tone === "missing")).toHaveLength(3);
  });
});
