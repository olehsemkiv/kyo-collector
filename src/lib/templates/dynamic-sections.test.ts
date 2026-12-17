import { describe, expect, it } from "vitest";
import { buildTemplateView } from "./progress";
import { buildDynamicSections, freezePayload, partTitle } from "./dynamic-sections";
import type { RuleItem } from "@/lib/types/template";

let n = 0;
const uid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;

type Over = Partial<RuleItem> & { album?: { id: string; title: string; year: number | null; date?: string | null } | null };

function item(over: Over = {}): RuleItem {
  const { album, ...rest } = over;
  const a = album === undefined ? null : album;
  return {
    card_id: uid(),
    caption: "Ver. A",
    image_path: "p",
    group_id: "g",
    group_name: "IVE",
    group_kind: "group",
    member_id: null,
    member_name: null,
    album_id: a?.id ?? null,
    album_title: a?.title ?? null,
    status: null,
    member_ids: [],
    member_names: null,
    album_year: a?.year ?? null,
    album_release_date: a?.date ?? null,
    album_cover_path: a ? `cover-${a.id}` : null,
    matched_total: 0,
    ...rest,
  };
}

const alb = (title: string, year: number | null, date: string | null = null) => ({ id: uid(), title, year, date });

describe("buildDynamicSections", () => {
  it("альбоми: новіші вгорі (дата в межах року), без року далі, «Інше» завжди останнє", () => {
    const may = alb("Май", 2024, "2024-05-01");
    const jan = alb("Січ", 2024, "2024-01-01");
    const y23 = alb("Рік", 2023);
    const none = alb("Без року", null);
    const items = [
      item({ album: null }),
      item({ album: none }),
      item({ album: y23 }),
      item({ album: jan }),
      item({ album: may }),
    ];
    const { sections } = buildDynamicSections(items);
    expect(sections.map((s) => s.title)).toEqual(["Май", "Січ", "Рік", "Без року", "Інше"]);
    expect(sections.map((s) => s.position)).toEqual([1, 2, 3, 4, 5]);
    expect(sections[0].id).toBe(`album:${may.id}`);
    expect(sections[4].id).toBe("none");
    expect(sections[4].album).toBeNull();
    expect(sections[0].album).toEqual({ id: may.id, title: "Май", year: 2024, cover_path: `cover-${may.id}` });
  });

  it("порядок карток: учасниці (uk), юніт поміж одиночних за підписом, «Уся група» в кінці, далі підпис картки", () => {
    const a = alb("A", 2024);
    const unit = item({ album: a, member_ids: ["1", "2"], member_names: "Gaeul, Yujin", caption: "u" });
    const gaeul = item({ album: a, member_ids: ["1"], member_names: "Gaeul", caption: "b" });
    const gaeul2 = item({ album: a, member_ids: ["1"], member_names: "Gaeul", caption: "a" });
    const rei = item({ album: a, member_ids: ["3"], member_names: "Rei", caption: "r" });
    const all = item({ album: a, member_ids: [], member_names: null, caption: "all" });
    const { items } = buildDynamicSections([all, rei, unit, gaeul, gaeul2]);
    expect(items.map((i) => i.caption)).toEqual(["a", "b", "u", "r", "all"]);
    expect(items.map((i) => i.position)).toEqual([1, 2, 3, 4, 5]);
    expect(new Set(items.map((i) => i.section_id)).size).toBe(1);
  });

  it("порожніх розділів немає; без карток — порожньо", () => {
    expect(buildDynamicSections([])).toEqual({ sections: [], items: [] });
  });

  it("результат сумісний із buildTemplateView (прогрес лише have)", () => {
    const a = alb("A", 2024);
    const { sections, items } = buildDynamicSections([
      item({ album: a, status: "have" }),
      item({ album: a, status: "shipping" }),
      item({ album: null, status: null }),
    ]);
    const v = buildTemplateView(sections, items, "all");
    expect(v.progress).toMatchObject({ total: 3, have: 1, shipping: 1 });
    expect(buildTemplateView(sections, items, "missing").sections[1].cards).toHaveLength(1);
  });
});

describe("freezePayload", () => {
  const many = (count: number, album: ReturnType<typeof alb> | null) =>
    Array.from({ length: count }, (_, i) => item({ album, caption: `c${String(i).padStart(4, "0")}` }));

  it("порядок збережено, «Інше» без album_id, альбомні — з album_id", () => {
    const a = alb("Love Dive", 2024);
    const r = freezePayload([...many(2, null), ...many(3, a)]);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.sections.map((s) => [s.title, s.album_id, s.card_ids.length])).toEqual([
        ["Love Dive", a.id, 3],
        ["Інше", null, 2],
      ]);
      expect(r.totalCards).toBe(5);
    }
  });

  it("101 картка в альбомі -> «Назва (1)» (100) і «Назва (2)» (1) з тим самим album_id", () => {
    const a = alb("Love Dive", 2024);
    const r = freezePayload(many(101, a));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.sections.map((s) => [s.title, s.card_ids.length, s.album_id])).toEqual([
        ["Love Dive (1)", 100, a.id],
        ["Love Dive (2)", 1, a.id],
      ]);
    }
  });

  it("рівно 100 карток не ділиться", () => {
    const r = freezePayload(many(100, alb("A", 2024)));
    expect(r.ok && r.sections.map((s) => s.title)).toEqual(["A"]);
  });

  it("довга назва із суфіксом ≤ 100 символів", () => {
    const long = "Я".repeat(100);
    expect([...partTitle(long, 12)].length).toBeLessThanOrEqual(100);
    expect(partTitle(long, 12).endsWith(" (12)")).toBe(true);
    const r = freezePayload(many(101, alb(long, 2024)));
    expect(r.ok && r.sections.every((s) => [...s.title].length <= 100)).toBe(true);
  });

  it("51 розділ -> too_many_sections", () => {
    const items = Array.from({ length: 51 }, (_, i) => item({ album: alb(`A${i}`, 2000 + (i % 20)) }));
    expect(freezePayload(items)).toEqual({ ok: false, reason: "too_many_sections" });
  });

  it("понад 1000 карток -> too_many_cards", () => {
    const a = alb("A", 2024);
    expect(freezePayload(many(1001, a))).toEqual({ ok: false, reason: "too_many_cards" });
  });

  it("порожній результат -> ok без розділів", () => {
    expect(freezePayload([])).toEqual({ ok: true, sections: [], totalCards: 0 });
  });
});
