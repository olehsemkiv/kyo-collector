import { describe, expect, it } from "vitest";
import {
  albumSelection,
  catalogUnavailable,
  describeMissing,
  describeRule,
  describeRuleChips,
  emptyRule,
  emptyRuleState,
  isRuleStateDirty,
  NO_ALBUM_VALUE,
  ruleFormFromTemplate,
  ruleFromRow,
  ruleKey,
  ruleToRpcArgs,
  ruleWarnings,
  setAlbumMode,
  setAlbumSelection,
  setExcludeTags,
  setIncludeTags,
  setRuleGroup,
  TEMPLATE_RULE_LIMITS,
  validateDynamicPayload,
  validateRule,
  type RuleCatalog,
  type RuleRow,
  type TemplateRule,
} from "./rule";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const G = id(1);
const G2 = id(2);
const A = id(10);
const B = id(11);
const X = id(20); // Love Dive, 2024
const Y = id(21); // Wave, 2023
const POB = id(30);
const JP = id(31);

const CATALOG: RuleCatalog = {
  groups: [
    { id: G, name: "IVE" },
    { id: G2, name: "ITZY" },
  ],
  members: [
    { id: A, name: "Gaeul", group_id: G },
    { id: B, name: "Yujin", group_id: G },
    { id: id(12), name: "Ryujin", group_id: G2 },
  ],
  albums: [
    { id: Y, title: "Wave", group_id: G, year: 2023, release_date: "2023-01-01" },
    { id: X, title: "Love Dive", group_id: G, year: 2024, release_date: "2024-05-01" },
    { id: id(22), title: "Other group album", group_id: G2, year: 2024, release_date: null },
  ],
  tags: [
    { id: POB, name: "POB" },
    { id: JP, name: "JP" },
  ],
};

const rule = (over: Partial<TemplateRule> = {}): TemplateRule => ({ ...emptyRule(), groupId: G, ...over });

describe("ruleFromRow / ruleToRpcArgs", () => {
  const row: RuleRow = {
    rule_group_id: G.toUpperCase(),
    rule_member_ids: [A, A, B],
    rule_album_ids: [],
    rule_album_none: false,
    rule_exclude_album_ids: [Y],
    rule_exclude_album_none: true,
    rule_tag_ids: [POB],
    rule_exclude_tag_ids: [JP],
  };

  it("колонки -> правило, режим «Усі альбоми» (є лише виключення), регістр і дублікати нормалізовано", () => {
    const r = ruleFromRow(row);
    expect(r.groupId).toBe(G);
    expect(r.memberIds).toEqual([A, B]);
    expect(r.albumMode).toBe("all");
    expect(r.excludeAlbumIds).toEqual([Y]);
    expect(r.excludeAlbumNone).toBe(true);
  });

  it("режим «Лише вибрані» виводиться з включення альбому або «Інше»", () => {
    expect(ruleFromRow({ ...row, rule_exclude_album_ids: [], rule_exclude_album_none: false, rule_album_ids: [X] }).albumMode).toBe("only");
    expect(ruleFromRow({ ...row, rule_exclude_album_ids: [], rule_exclude_album_none: false, rule_album_none: true }).albumMode).toBe("only");
  });

  it("null-колонки (старий рядок) -> порожнє правило без гурту", () => {
    const r = ruleFromRow({
      rule_group_id: null,
      rule_member_ids: null,
      rule_album_ids: null,
      rule_album_none: null,
      rule_exclude_album_ids: null,
      rule_exclude_album_none: null,
      rule_tag_ids: null,
      rule_exclude_tag_ids: null,
    });
    expect(r).toEqual(emptyRule());
  });

  it("args: у режимі all включення порожні, у only — виключення", () => {
    const all = ruleToRpcArgs(rule({ albumMode: "all", albumIds: [X], albumNone: true, excludeAlbumIds: [Y], excludeAlbumNone: true }));
    expect(all).toMatchObject({ p_album_ids: [], p_album_none: false, p_exclude_album_ids: [Y], p_exclude_album_none: true });
    const only = ruleToRpcArgs(rule({ albumMode: "only", albumIds: [X], albumNone: true, excludeAlbumIds: [Y], excludeAlbumNone: true }));
    expect(only).toMatchObject({ p_album_ids: [X], p_album_none: true, p_exclude_album_ids: [], p_exclude_album_none: false });
  });

  it("args: uuid у нижньому регістрі, без дублікатів; порожній гурт -> null", () => {
    const a = ruleToRpcArgs(rule({ groupId: G.toUpperCase(), memberIds: [A.toUpperCase(), A, B] }));
    expect(a.p_group_id).toBe(G);
    expect(a.p_member_ids).toEqual([A, B]);
    expect(ruleToRpcArgs(emptyRule()).p_group_id).toBeNull();
  });

  it("круговий обіг колонки -> правило -> args -> правило", () => {
    const r = ruleFromRow(row);
    const args = ruleToRpcArgs(r);
    expect(args).toEqual({
      p_group_id: G,
      p_member_ids: [A, B],
      p_album_ids: [],
      p_album_none: false,
      p_exclude_album_ids: [Y],
      p_exclude_album_none: true,
      p_tag_ids: [POB],
      p_exclude_tag_ids: [JP],
    });
  });

  it("ruleKey не залежить від порядку вибору в режимі, що не діє", () => {
    expect(ruleKey(rule({ albumMode: "all", albumIds: [X] }))).toBe(ruleKey(rule({ albumMode: "all", albumIds: [] })));
  });
});

describe("стан форми", () => {
  it("зміна гурту скидає учасниць і альбоми, але не теги", () => {
    const r = setRuleGroup(
      rule({ memberIds: [A], albumMode: "only", albumIds: [X], albumNone: true, tagIds: [POB], excludeTagIds: [JP] }),
      G2,
    );
    expect(r).toMatchObject({ groupId: G2, memberIds: [], albumMode: "all", albumIds: [], albumNone: false, tagIds: [POB], excludeTagIds: [JP] });
  });

  it("той самий гурт — той самий об'єкт", () => {
    const r = rule();
    expect(setRuleGroup(r, G)).toBe(r);
  });

  it("перемикання режиму переносить вибір між включенням і виключенням, обидва не заповнені одночасно", () => {
    const all = rule({ albumMode: "all", excludeAlbumIds: [Y], excludeAlbumNone: true });
    const only = setAlbumMode(all, "only");
    expect(only).toMatchObject({ albumMode: "only", albumIds: [Y], albumNone: true, excludeAlbumIds: [], excludeAlbumNone: false });
    expect(setAlbumMode(only, "all")).toMatchObject({ albumMode: "all", excludeAlbumIds: [Y], excludeAlbumNone: true, albumIds: [], albumNone: false });
  });

  it("albumSelection / setAlbumSelection: «none» = «Інше», діє на активний список", () => {
    const only = setAlbumSelection(rule({ albumMode: "only" }), [NO_ALBUM_VALUE, X, X]);
    expect(only).toMatchObject({ albumIds: [X], albumNone: true, excludeAlbumIds: [] });
    expect(albumSelection(only)).toEqual([NO_ALBUM_VALUE, X]);
    const all = setAlbumSelection(rule({ albumMode: "all" }), [Y]);
    expect(all).toMatchObject({ excludeAlbumIds: [Y], excludeAlbumNone: false, albumIds: [] });
    expect(albumSelection(all)).toEqual([Y]);
  });

  it("тег не може бути в обох списках: додавання в один прибирає з іншого", () => {
    const r = setIncludeTags(rule({ excludeTagIds: [POB, JP] }), [POB]);
    expect(r).toMatchObject({ tagIds: [POB], excludeTagIds: [JP] });
    const r2 = setExcludeTags(r, [POB]);
    expect(r2).toMatchObject({ tagIds: [], excludeTagIds: [POB] });
  });
});

describe("validateRule", () => {
  it("коректне правило — без помилок", () => {
    expect(validateRule(rule())).toEqual([]);
    expect(validateRule(rule({ memberIds: [A], tagIds: [POB], excludeTagIds: [JP] }), { groupKind: "group" })).toEqual([]);
  });
  it("без гурту", () => {
    expect(validateRule(emptyRule())).toContain("Оберіть гурт");
  });
  it("соло з учасницями", () => {
    expect(validateRule(rule({ memberIds: [A] }), { groupKind: "solo" })).toHaveLength(1);
    expect(validateRule(rule(), { groupKind: "solo" })).toEqual([]);
  });
  it("«Лише вибрані» без вибору", () => {
    expect(validateRule(rule({ albumMode: "only" }))).toHaveLength(1);
    expect(validateRule(rule({ albumMode: "only", albumNone: true }))).toEqual([]);
    expect(validateRule(rule({ albumMode: "only", albumIds: [X] }))).toEqual([]);
  });
  it("тег в обох списках", () => {
    expect(validateRule(rule({ tagIds: [POB], excludeTagIds: [POB] }))).toHaveLength(1);
  });
  it("ліміти", () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => id(1000 + i));
    expect(validateRule(rule({ memberIds: many(TEMPLATE_RULE_LIMITS.members + 1) }))).toHaveLength(1);
    expect(validateRule(rule({ excludeAlbumIds: many(TEMPLATE_RULE_LIMITS.albums + 1) }))).toHaveLength(1);
    expect(validateRule(rule({ tagIds: many(TEMPLATE_RULE_LIMITS.tags + 1) }))).toHaveLength(1);
    expect(validateRule(rule({ memberIds: many(TEMPLATE_RULE_LIMITS.members) }))).toEqual([]);
  });
});

describe("validateDynamicPayload", () => {
  const base = {
    title: "  Gaeul POB ",
    description: " ",
    rule: {
      groupId: G,
      memberIds: [A],
      albumMode: "all",
      albumIds: [],
      albumNone: false,
      excludeAlbumIds: [Y],
      excludeAlbumNone: false,
      tagIds: [POB],
      excludeTagIds: [JP],
    },
  };
  const bad = (over: Record<string, unknown>) => validateDynamicPayload({ ...base, rule: { ...base.rule, ...over } });

  it("приймає коректний payload і нормалізує", () => {
    const v = validateDynamicPayload(base);
    expect(v.ok).toBe(true);
    if (v.ok) {
      expect(v.data.title).toBe("Gaeul POB");
      expect(v.data.description).toBeNull();
      expect(v.data.rule.groupId).toBe(G);
    }
  });
  it("верхній регістр і дублікати нормалізуються", () => {
    const v = bad({ groupId: G.toUpperCase(), memberIds: [A.toUpperCase(), A] });
    expect(v.ok).toBe(true);
    if (v.ok) expect(v.data.rule.memberIds).toEqual([A]);
  });
  it("не-uuid і ін'єкційний рядок у groupId", () => {
    expect(bad({ groupId: "x" }).ok).toBe(false);
    expect(bad({ groupId: `${G},album_id.is.null` }).ok).toBe(false);
    expect(bad({ memberIds: ["1) or (1=1"] }).ok).toBe(false);
    expect(bad({ tagIds: [123] }).ok).toBe(false);
  });
  it("не-масив, не-boolean, невідомий режим, зайві поля", () => {
    expect(bad({ memberIds: "x" }).ok).toBe(false);
    expect(bad({ albumNone: "yes" }).ok).toBe(false);
    expect(bad({ albumMode: "some" }).ok).toBe(false);
    expect(bad({ extra: 1 }).ok).toBe(false);
    expect(validateDynamicPayload({ ...base, extra: 1 }).ok).toBe(false);
    expect(validateDynamicPayload(null).ok).toBe(false);
    expect(validateDynamicPayload({ ...base, rule: null }).ok).toBe(false);
    expect(validateDynamicPayload({ ...base, rule: [] }).ok).toBe(false);
  });
  it("порожня назва, гурт і правила взаємодії", () => {
    expect(validateDynamicPayload({ ...base, title: " " }).ok).toBe(false);
    expect(bad({ groupId: "" }).ok).toBe(false);
    expect(bad({ albumMode: "only" }).ok).toBe(false);
    expect(bad({ tagIds: [POB], excludeTagIds: [POB] }).ok).toBe(false);
  });
  it("зайвий список у протилежному режимі відкидається, а не вважається помилкою", () => {
    const v = bad({ albumMode: "all", albumIds: [X], albumNone: true });
    expect(v.ok).toBe(true);
    if (v.ok) expect(v.data.rule).toMatchObject({ albumIds: [], albumNone: false, excludeAlbumIds: [Y] });
  });
  it("ліміти розмірів", () => {
    const many = Array.from({ length: TEMPLATE_RULE_LIMITS.tags + 1 }, (_, i) => id(2000 + i));
    expect(bad({ tagIds: many, excludeTagIds: [] }).ok).toBe(false);
  });
});

describe("ruleWarnings", () => {
  it("правило без видаленого — без попереджень", () => {
    const w = ruleWarnings(rule({ memberIds: [A], excludeAlbumIds: [Y], tagIds: [POB], excludeTagIds: [JP] }), CATALOG);
    expect(w).toEqual({ groupMissing: false, missing: [] });
  });
  it("видалений гурт: лише groupMissing", () => {
    expect(ruleWarnings(rule({ groupId: id(99), memberIds: [A] }), CATALOG)).toEqual({ groupMissing: true, missing: [] });
  });
  it("видалені учасниця, альбом (обидва списки) і тег (обидва списки)", () => {
    const w = ruleWarnings(
      rule({ memberIds: [id(98)], albumMode: "only", albumIds: [id(97)], excludeAlbumIds: [id(96)], tagIds: [id(95)], excludeTagIds: [id(94)] }),
      CATALOG,
    );
    expect(w.missing).toEqual([
      { kind: "member", role: "include", id: id(98) },
      { kind: "album", role: "include", id: id(97) },
      { kind: "album", role: "exclude", id: id(96) },
      { kind: "tag", role: "include", id: id(95) },
      { kind: "tag", role: "exclude", id: id(94) },
    ]);
  });
  it("учасниця й альбом з іншого гурту вважаються видаленими", () => {
    const w = ruleWarnings(rule({ memberIds: [id(12)], excludeAlbumIds: [id(22)] }), CATALOG);
    expect(w.missing.map((m) => m.kind)).toEqual(["member", "album"]);
  });
  it("describeMissing перелічує, що саме видалено", () => {
    expect(describeMissing({ groupMissing: true, missing: [] })).toEqual(["гурт"]);
    expect(describeMissing({ groupMissing: false, missing: [{ kind: "tag", role: "exclude", id: "x" }] })).toEqual(["тег"]);
  });
});

describe("ruleFormFromTemplate", () => {
  const t = (r: TemplateRule) => ({ title: "T", description: null, rule: r });
  it("без видаленого — стан як є, dropped порожній", () => {
    const { state, dropped } = ruleFormFromTemplate(t(rule({ memberIds: [A], tagIds: [POB] })), CATALOG);
    expect(state.rule.memberIds).toEqual([A]);
    expect(state.description).toBe("");
    expect(dropped).toEqual({ groupMissing: false, missing: [] });
  });
  it("прибирає видалене й повертає dropped", () => {
    const { state, dropped } = ruleFormFromTemplate(
      t(rule({ memberIds: [A, id(98)], excludeAlbumIds: [id(96), Y], tagIds: [POB, id(95)], excludeTagIds: [id(94)] })),
      CATALOG,
    );
    expect(state.rule).toMatchObject({ memberIds: [A], excludeAlbumIds: [Y], tagIds: [POB], excludeTagIds: [] });
    expect(dropped.missing).toHaveLength(4);
  });
  it("«Лише вибрані», де вибране видалено повністю, повертається до «Усі альбоми»", () => {
    const { state } = ruleFormFromTemplate(t(rule({ albumMode: "only", albumIds: [id(97)] })), CATALOG);
    expect(state.rule.albumMode).toBe("all");
  });
  it("видалений гурт: порожній гурт, учасниці й альбоми скинуто, теги лишилися", () => {
    const { state, dropped } = ruleFormFromTemplate(t(rule({ groupId: id(99), memberIds: [A], tagIds: [POB] })), CATALOG);
    expect(dropped.groupMissing).toBe(true);
    expect(state.rule).toMatchObject({ groupId: "", memberIds: [], tagIds: [POB] });
  });
});

describe("describeRuleChips / describeRule", () => {
  it("гурт, учасниці за алфавітом, «Усі альбоми», крім альбомів і «Інше», теги", () => {
    const r = rule({ memberIds: [B, A], excludeAlbumIds: [Y], excludeAlbumNone: true, tagIds: [POB], excludeTagIds: [JP] });
    expect(describeRuleChips(r, CATALOG)).toEqual([
      { label: "IVE", tone: "include" },
      { label: "Gaeul", tone: "include" },
      { label: "Yujin", tone: "include" },
      { label: "Усі альбоми", tone: "include" },
      { label: "крім Wave", tone: "exclude" },
      { label: "крім Інше", tone: "exclude" },
      { label: "з тегом POB", tone: "include" },
      { label: "без JP", tone: "exclude" },
    ]);
    expect(describeRule(r, CATALOG)).toBe("IVE · Gaeul · Yujin · Усі альбоми · крім Wave · крім Інше · з тегом POB · без JP");
  });
  it("«Лише вибрані»: альбоми від новіших, «Інше» в кінці; без учасниць — «Усі учасниці»", () => {
    const chips = describeRuleChips(rule({ albumMode: "only", albumIds: [Y, X], albumNone: true }), CATALOG).map((c) => c.label);
    expect(chips).toEqual(["IVE", "Усі учасниці", "Love Dive", "Wave", "Інше"]);
  });
  it("видалене — тон missing", () => {
    const chips = describeRuleChips(rule({ memberIds: [id(98)], tagIds: [id(95)], excludeAlbumIds: [id(96)] }), CATALOG);
    expect(chips.filter((c) => c.tone === "missing").map((c) => c.label)).toEqual([
      "учасниця (видалено)",
      "альбом (видалено)",
      "тег (видалено)",
    ]);
  });
  it("видалений гурт — один чип; без гурту — порожньо", () => {
    expect(describeRuleChips(rule({ groupId: id(99) }), CATALOG)).toEqual([{ label: "Гурт (видалено)", tone: "missing" }]);
    expect(describeRuleChips(emptyRule(), CATALOG)).toEqual([]);
  });
});

describe("isRuleStateDirty", () => {
  const base = { title: "T", description: "", rule: rule({ memberIds: [A, B], tagIds: [POB] }) };
  it("перестановка масиву і пробіли в назві — не зміна", () => {
    expect(isRuleStateDirty(base, { ...base, title: " T ", rule: { ...base.rule, memberIds: [B, A] } })).toBe(false);
  });
  it("нова учасниця, інший режим, прапорець, назва — зміна", () => {
    expect(isRuleStateDirty(base, { ...base, rule: { ...base.rule, memberIds: [A, B, id(12)] } })).toBe(true);
    expect(isRuleStateDirty(base, { ...base, rule: { ...base.rule, albumMode: "only" } })).toBe(true);
    expect(isRuleStateDirty(base, { ...base, rule: { ...base.rule, excludeAlbumNone: true } })).toBe(true);
    expect(isRuleStateDirty(base, { ...base, title: "T2" })).toBe(true);
    expect(isRuleStateDirty(emptyRuleState(), emptyRuleState())).toBe(false);
  });
});

describe("catalogUnavailable", () => {
  const empty: RuleCatalog = { groups: [], members: [], albums: [], tags: [] };
  it("правило посилається, а список порожній — каталог недоступний", () => {
    expect(catalogUnavailable(rule(), empty)).toBe(true);
    expect(catalogUnavailable(rule(), { ...CATALOG, groups: [] })).toBe(true);
    expect(catalogUnavailable(rule({ memberIds: [A] }), { ...CATALOG, members: [] })).toBe(true);
    expect(catalogUnavailable(rule({ excludeAlbumIds: [X] }), { ...CATALOG, albums: [] })).toBe(true);
    expect(catalogUnavailable(rule({ excludeTagIds: [JP] }), { ...CATALOG, tags: [] })).toBe(true);
  });
  it("правило без посилань або повний каталог — доступний", () => {
    expect(catalogUnavailable(rule(), CATALOG)).toBe(false);
    expect(catalogUnavailable(emptyRule(), empty)).toBe(false);
    expect(catalogUnavailable(rule({ tagIds: [POB] }), { ...CATALOG, albums: [] })).toBe(false);
  });
});
