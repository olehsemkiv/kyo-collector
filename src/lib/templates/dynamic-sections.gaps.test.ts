import { describe, expect, it } from "vitest";
import { buildDynamicSections, freezePayload, partTitle } from "./dynamic-sections";
import { TEMPLATE_LIMITS } from "./limits";
import { validateTemplatePayload } from "./validation";
import type { RuleItem } from "@/lib/types/template";

let n = 0;
const uid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;

function item(album: { id: string; title: string; year?: number | null } | null, over: Partial<RuleItem> = {}): RuleItem {
  return {
    card_id: uid(),
    caption: "Ver. A",
    image_path: "p",
    group_id: "g",
    group_name: "IVE",
    group_kind: "group",
    member_id: null,
    member_name: null,
    album_id: album?.id ?? null,
    album_title: album?.title ?? null,
    status: null,
    member_ids: [],
    member_names: null,
    album_year: album ? (album.year ?? 2024) : null,
    album_release_date: null,
    album_cover_path: null,
    matched_total: 0,
    ...over,
  };
}
const album = (title: string, year = 2024) => ({ id: uid(), title, year });
const many = (k: number, a: ReturnType<typeof album> | null) => Array.from({ length: k }, () => item(a));

describe("freezePayload: прогалини", () => {
  it("250 карток в одному альбомі -> (1)=100, (2)=100, (3)=50, усі id по одному разу, порядок збережено", () => {
    const a = album("Love Dive");
    const items = many(250, a);
    const r = freezePayload(items);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.sections.map((s) => [s.title, s.card_ids.length])).toEqual([
      ["Love Dive (1)", 100],
      ["Love Dive (2)", 100],
      ["Love Dive (3)", 50],
    ]);
    expect(r.sections.every((s) => s.album_id === a.id)).toBe(true);
    const flat = r.sections.flatMap((s) => s.card_ids);
    expect(new Set(flat).size).toBe(250);
    expect(r.totalCards).toBe(250);
  });

  it("ділення «Інше» понад 100: «Інше (1)», album_id null", () => {
    const r = freezePayload(many(101, null));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.sections.map((s) => s.title)).toEqual(["Інше (1)", "Інше (2)"]);
      expect(r.sections.every((s) => s.album_id === null)).toBe(true);
    }
  });

  it("рівно 50 розділів — ок; 49 альбомів + один на 101 картку (дає 51 розділ) -> too_many_sections", () => {
    const fifty = Array.from({ length: 50 }, (_, i) => item(album(`A${i}`, 2000 + i)));
    expect(freezePayload(fifty).ok).toBe(true);
    const items = [...Array.from({ length: 49 }, (_, i) => item(album(`B${i}`, 1900 + i))), ...many(101, album("Big"))];
    expect(freezePayload(items)).toEqual({ ok: false, reason: "too_many_sections" });
  });

  it("50 альбомів, один з яких «Інше» (50 розділів) — ок; 50 альбомів + «Інше» (51) — відмова", () => {
    const albums = Array.from({ length: 50 }, (_, i) => item(album(`C${i}`, 1000 + i)));
    expect(freezePayload([...albums, item(null)])).toEqual({ ok: false, reason: "too_many_sections" });
    expect(freezePayload([...albums.slice(1), item(null)]).ok).toBe(true);
  });

  it("рівно 1000 карток (11 розділів) — ок; 1001 — too_many_cards", () => {
    const albums = Array.from({ length: 10 }, (_, i) => album(`D${i}`, 2000 + i));
    const items = [...albums.flatMap((a) => many(100, a))]; // 1000
    const ok = freezePayload(items);
    expect(ok.ok).toBe(true);
    expect(freezePayload([...items, item(null)])).toEqual({ ok: false, reason: "too_many_cards" });
  });

  it("результат завжди проходить validateTemplatePayload (мінімум для ручного темплейту)", () => {
    const a = album("Love Dive");
    const r = freezePayload([...many(130, a), ...many(3, null)]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const v = validateTemplatePayload({ title: "T", description: null, sections: r.sections });
    expect(v.ok).toBe(true);
  });

  it("порожній результат -> ok з нулем розділів; validateTemplatePayload це приймає (заморожування порожнього не падає на TS)", () => {
    const r = freezePayload([]);
    expect(r).toEqual({ ok: true, sections: [], totalCards: 0 });
    expect(validateTemplatePayload({ title: "T", description: null, sections: [] }).ok).toBe(true);
  });

  it("назва альбому з пробілами нормалізується; довга назва без ділення обрізається до 100", () => {
    const r = freezePayload([item({ id: uid(), title: "  Love   Dive  ", year: 2024 })]);
    expect(r.ok && r.sections[0].title).toBe("Love Dive");
    const long = freezePayload([item({ id: uid(), title: "ы".repeat(150), year: 2024 })]);
    expect(long.ok && [...long.sections[0].title].length).toBe(TEMPLATE_LIMITS.title);
  });

  it("однакова назва двох різних альбомів не зливає їх у один розділ", () => {
    const a1 = album("Same", 2024);
    const a2 = album("Same", 2023);
    const r = freezePayload([item(a1), item(a2)]);
    expect(r.ok && r.sections.map((s) => s.album_id)).toEqual([a1.id, a2.id]);
  });
});

describe("partTitle: прогалини", () => {
  it("ніколи не перевищує 100 символів для n = 1..999 (емодзі рахуються як 1 символ)", () => {
    const t = "😀".repeat(100);
    for (const k of [1, 9, 10, 99, 100, 999]) {
      const p = partTitle(t, k);
      expect([...p].length, String(k)).toBeLessThanOrEqual(TEMPLATE_LIMITS.title);
      expect(p.endsWith(` (${k})`)).toBe(true);
    }
  });

  it("коротка назва лишається цілою", () => {
    expect(partTitle("Wave", 2)).toBe("Wave (2)");
  });
});

describe("buildDynamicSections: прогалини", () => {
  it("соло-виконавець (member_id = єдина, member_names однакові) — один розділ, стабільний порядок за підписом", () => {
    const a = album("Solo Album");
    const mk = (cap: string) =>
      item(a, { caption: cap, group_kind: "solo", member_id: "m1", member_name: "IU", member_ids: ["m1"], member_names: "IU" });
    const r = buildDynamicSections([mk("b"), mk("a"), mk("c")]);
    expect(r.sections).toHaveLength(1);
    expect(r.items.map((i) => i.caption)).toEqual(["a", "b", "c"]);
    expect(r.items.map((i) => i.position)).toEqual([1, 2, 3]);
  });

  it("юніт-картка з двома учасницями потрапляє в розділ один раз", () => {
    const a = album("X");
    const unit = item(a, { member_ids: ["g", "y"], member_names: "Gaeul, Yujin" });
    const r = buildDynamicSections([unit]);
    expect(r.items.filter((i) => i.card_id === unit.card_id)).toHaveLength(1);
  });

  it("лише «Інше»: один розділ, album=null, position=1", () => {
    const r = buildDynamicSections([item(null), item(null)]);
    expect(r.sections).toHaveLength(1);
    expect(r.sections[0]).toMatchObject({ id: "none", title: "Інше", position: 1, album: null });
  });

  it("не мутує вхідний масив", () => {
    const a = album("X");
    const input = [item(a, { caption: "z" }), item(a, { caption: "a" })];
    const copy = input.map((i) => i.card_id);
    buildDynamicSections(input);
    expect(input.map((i) => i.card_id)).toEqual(copy);
  });

  it("порожній альбомний заголовок (null) не ламає сортування", () => {
    const id1 = uid();
    const r = buildDynamicSections([item({ id: id1, title: "", year: 2024 }, { album_title: null })]);
    expect(r.sections).toHaveLength(1);
  });
});
