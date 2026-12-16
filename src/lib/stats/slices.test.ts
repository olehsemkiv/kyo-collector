import { describe, expect, it } from "vitest";
import {
  albumItems,
  bucketSlices,
  groupTotals,
  largestRemainderPercents,
  memberItems,
  percentLabel,
  plural,
  sortStatItems,
  toSlices,
  totals,
  CARD_FORMS,
  COPY_FORMS,
  MEMBER_FORMS,
  type AlbumStatRow,
  type StatItem,
} from "./slices";
import { CHART_COLORS, COLOR_NONE, COLOR_OTHER } from "./palette";

describe("largestRemainderPercents", () => {
  it("приклади з плану", () => {
    expect(largestRemainderPercents([6, 3, 3, 4])).toEqual([37, 19, 19, 25]);
    expect(largestRemainderPercents([7, 5, 2, 2])).toEqual([44, 31, 13, 12]);
    expect(largestRemainderPercents([1, 1, 1])).toEqual([34, 33, 33]);
    expect(largestRemainderPercents([1, 999])).toEqual([0, 100]);
    expect(largestRemainderPercents([0, 0])).toEqual([0, 0]);
    expect(largestRemainderPercents([])).toEqual([]);
    expect(largestRemainderPercents([5])).toEqual([100]);
  });
  it("властивість: сума 100, кожен результат floor або floor+1", () => {
    let seed = 12345;
    const rnd = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    for (let n = 0; n < 200; n++) {
      const len = 1 + Math.floor(rnd() * 12);
      const values = Array.from({ length: len }, () => Math.floor(rnd() * 50));
      const total = values.reduce((a, b) => a + b, 0);
      const res = largestRemainderPercents(values);
      if (total === 0) {
        expect(res.every((x) => x === 0)).toBe(true);
        continue;
      }
      expect(res.reduce((a, b) => a + b, 0)).toBe(100);
      values.forEach((v, i) => {
        const fl = Math.floor((v * 100) / total);
        expect([fl, fl + 1]).toContain(res[i]);
      });
    }
  });
});

describe("percentLabel", () => {
  it("формати", () => {
    expect(percentLabel(1, 0)).toBe("<1%");
    expect(percentLabel(0, 0)).toBe("0%");
    expect(percentLabel(5, 37)).toBe("37%");
  });
});

const item = (key: string, cards: number, extra: Partial<StatItem> = {}): StatItem => ({
  key,
  label: key,
  cards,
  copies: cards,
  kind: "item",
  ...extra,
});
const none = (cards: number): StatItem => ({
  key: "none",
  label: "Інше",
  cards,
  copies: cards,
  kind: "none",
});

describe("sortStatItems: дата релізу", () => {
  it("при рівних картках і році спершу новіша дата", () => {
    const mk = (key: string, releaseDate: string | null): StatItem => ({
      key,
      label: key,
      cards: 3,
      copies: 3,
      kind: "item",
      year: 2022,
      releaseDate,
    });
    const sorted = sortStatItems([mk("a", "2022-03-12"), mk("b", "2022-11-01"), mk("c", null)]);
    expect(sorted.map((i) => i.key)).toEqual(["b", "a", "c"]);
  });
});

describe("sortStatItems", () => {
  it("рівні cards: новіший рік, null-рік після, назва, id", () => {
    const sorted = sortStatItems([
      item("b", 5, { year: null }),
      item("a", 5, { year: 2020 }),
      item("c", 5, { year: 2022 }),
      item("z", 5, { year: 2022, label: "d" }),
      item("a2", 5, { year: 2020 }),
    ]);
    expect(sorted.map((i) => i.key)).toEqual(["c", "z", "a", "a2", "b"]);
  });
  it("cards desc, other перед none в кінці", () => {
    const other: StatItem = { ...item("other", 100), kind: "other" };
    const sorted = sortStatItems([none(50), item("x", 1), other, item("y", 3)]);
    expect(sorted.map((i) => i.key)).toEqual(["y", "x", "other", "none"]);
  });
});

describe("bucketSlices", () => {
  const many = (n: number) => Array.from({ length: n }, (_, i) => item(`i${i}`, n - i));
  const sum = (xs: StatItem[], k: "cards" | "copies") => xs.reduce((s, i) => s + i[k], 0);

  it("8 без none -> 8 без «Інших»", () => {
    const r = bucketSlices(many(8));
    expect(r).toHaveLength(8);
    expect(r.some((i) => i.kind === "other")).toBe(false);
  });
  it("7 + none -> 8 без «Інших»", () => {
    const r = bucketSlices([...many(7), none(2)]);
    expect(r).toHaveLength(8);
    expect(r[7].kind).toBe("none");
  });
  it("9 без none -> 7 + «Решта альбомів (2)»", () => {
    const items = many(9);
    const r = bucketSlices(items);
    expect(r).toHaveLength(8);
    expect(r[7].kind).toBe("other");
    expect(r[7].label).toBe("Решта альбомів (2)");
    expect(r[7].cards).toBe(2 + 1);
    expect(sum(r, "cards")).toBe(sum(items, "cards"));
  });
  it("13 + none -> 6 + «Решта альбомів (7)» + «Інше»", () => {
    const items = [...many(13), none(4)];
    const r = bucketSlices(items);
    expect(r).toHaveLength(8);
    expect(r.filter((i) => i.kind === "item")).toHaveLength(6);
    expect(r[6].label).toBe("Решта альбомів (7)");
    expect(r[7].kind).toBe("none");
    expect(sum(r, "cards")).toBe(sum(items, "cards"));
    expect(sum(r, "copies")).toBe(sum(items, "copies"));
  });
  it("none не потрапляє в «Інші», навіть якщо він малий", () => {
    const r = bucketSlices([...many(12), none(1)]);
    expect(r).toHaveLength(8);
    expect(r.at(-1)!.kind).toBe("none");
    expect(r.at(-1)!.cards).toBe(1);
    expect(r.find((i) => i.kind === "other")!.label).toBe("Решта альбомів (6)");
  });
  it("відмінки", () => {
    expect(bucketSlices(many(10))[7].label).toBe("Решта альбомів (3)");
    expect(bucketSlices(many(12))[7].label).toBe("Решта альбомів (5)");
    expect(bucketSlices(many(28))[7].label).toBe("Решта альбомів (21)");
  });
  it("власний підпис для учасниць", () => {
    const r = bucketSlices(many(10), {
      otherLabel: (k) => `Інші (${k} ${plural(k, MEMBER_FORMS)})`,
    });
    expect(r[7].label).toBe("Інші (3 учасниці)");
  });
  it("ігнорує елементи з нульовими cards і none без карток", () => {
    expect(bucketSlices([item("a", 0), none(0)])).toEqual([]);
  });
});

describe("toSlices", () => {
  it("кольори за рангом, нейтральні для none/other", () => {
    const other: StatItem = { ...item("other", 2), kind: "other" };
    const s = toSlices([item("a", 5), item("b", 3), other, none(2)]);
    expect(s[0].color).toBe(CHART_COLORS[0]);
    expect(s[1].color).toBe(CHART_COLORS[1]);
    expect(s[2].color).toBe(COLOR_OTHER);
    expect(s[3].color).toBe(COLOR_NONE);
    expect(s.reduce((a, b) => a + b.percent, 0)).toBe(100);
  });
  it("звичайні сегменти мають різні кольори", () => {
    const s = toSlices(Array.from({ length: 8 }, (_, i) => item(`i${i}`, 8 - i)));
    expect(new Set(s.map((x) => x.color)).size).toBe(8);
  });
});

const row = (p: Partial<AlbumStatRow>): AlbumStatRow => ({
  group_id: "g1",
  group_name: "Alpha",
  album_id: "a1",
  album_title: "One",
  album_year: 2021,
  cards: 1,
  copies: 1,
  ...p,
});

describe("albumItems", () => {
  const rows = [
    row({ album_id: "a1", cards: 6, copies: 6 }),
    row({ album_id: null, album_title: null, album_year: null, cards: 4, copies: 4 }),
    row({ group_id: "g2", group_name: "Beta", album_id: "b1", album_title: "B", album_year: null, cards: 2, copies: 3 }),
    row({ group_id: "g2", group_name: "Beta", album_id: null, album_title: null, album_year: null, cards: 1, copies: 1 }),
  ];
  it("усі групи: один «Інше» з сумою, sublabel = група", () => {
    const r = albumItems(rows, null);
    const nones = r.filter((i) => i.kind === "none");
    expect(nones).toHaveLength(1);
    expect(nones[0].cards).toBe(5);
    expect(r.find((i) => i.key === "a1")!.sublabel).toBe("Alpha");
    expect(r.find((i) => i.key === "a1")!.label).toBe("One · 2021");
    expect(r.find((i) => i.key === "b1")!.label).toBe("B");
  });
  it("з groupId: лише ця група, без sublabel", () => {
    const r = albumItems(rows, "g1");
    expect(r.map((i) => i.key)).toEqual(["a1", "none"]);
    expect(r[0].sublabel).toBeUndefined();
    expect(r[1].cards).toBe(4);
  });
});

describe("memberItems", () => {
  it("member_id null -> «Уся група»", () => {
    const r = memberItems([
      { group_id: "g", member_id: "m1", member_name: "Ari", cards: 7, copies: 7 },
      { group_id: "g", member_id: null, member_name: null, cards: 2, copies: 2 },
    ]);
    expect(r[1]).toMatchObject({ kind: "none", label: "Уся група", cards: 2 });
    expect(r[0]).toMatchObject({ kind: "item", label: "Ari" });
  });
});

describe("groupTotals / totals", () => {
  const rows = [
    row({ group_id: "g1", group_name: "Alpha", cards: 3, copies: 4 }),
    row({ group_id: "g1", group_name: "Alpha", album_id: null, cards: 2, copies: 2 }),
    row({ group_id: "g2", group_name: "Beta", cards: 10, copies: 10 }),
    row({ group_id: "g3", group_name: "Aaa", cards: 5, copies: 5 }),
  ];
  it("групує й сортує", () => {
    expect(groupTotals(rows)).toEqual([
      { id: "g2", name: "Beta", cards: 10, copies: 10 },
      { id: "g3", name: "Aaa", cards: 5, copies: 5 },
      { id: "g1", name: "Alpha", cards: 5, copies: 6 },
    ].sort((a, b) => b.cards - a.cards || a.name.localeCompare(b.name, "uk")));
  });
  it("totals", () => {
    expect(totals(rows)).toEqual({ cards: 20, copies: 21 });
    expect(totals([])).toEqual({ cards: 0, copies: 0 });
  });
});

describe("plural", () => {
  it("картки", () => {
    const f = (n: number) => plural(n, CARD_FORMS);
    expect([1, 21, 101].map(f)).toEqual(["картка", "картка", "картка"]);
    expect([2, 3, 4, 22].map(f)).toEqual(["картки", "картки", "картки", "картки"]);
    expect([5, 11, 12, 14, 111, 0].map(f).every((x) => x === "карток")).toBe(true);
  });
  it("копії", () => {
    expect(plural(1, COPY_FORMS)).toBe("копія");
    expect(plural(3, COPY_FORMS)).toBe("копії");
    expect(plural(73, COPY_FORMS)).toBe("копії");
    expect(plural(75, COPY_FORMS)).toBe("копій");
  });
});

import { percentsOfBase } from "./slices";

describe("percentsOfBase (юніт-картки: відсоток від реальної кількості карток)", () => {
  it("сума може перевищувати 100", () => {
    // 10 карток, одна юніт-картка Yuna+Yeji: Yuna на 6, Yeji на 5 -> 60% і 50%
    expect(percentsOfBase([6, 5], 10)).toEqual([60, 50]);
    expect(percentsOfBase([8, 7], 10).reduce((a, b) => a + b, 0)).toBeGreaterThan(100);
  });
  it("не більше 100, нуль/некоректна база -> нулі", () => {
    expect(percentsOfBase([12], 10)).toEqual([100]);
    expect(percentsOfBase([3], 0)).toEqual([0]);
    expect(percentsOfBase([0, -1, Number.NaN], 5)).toEqual([0, 0, 0]);
  });
  it("toSlices з percentBase: «<1%» для малих", () => {
    const items = [
      { key: "a", label: "A", cards: 6, copies: 6, kind: "item" as const },
      { key: "b", label: "B", cards: 1, copies: 1, kind: "item" as const },
    ];
    const s = toSlices(items, undefined, 1000);
    expect(s.map((x) => x.percentLabel)).toEqual(["1%", "<1%"]);
    const t = toSlices(items, undefined, 10);
    expect(t.map((x) => x.percent)).toEqual([60, 10]);
  });
});

describe("toSlices: colorOverrides", () => {
  const items = [
    { key: "a", label: "A", cards: 3, copies: 3, kind: "item" as const },
    { key: "b", label: "B", cards: 2, copies: 2, kind: "item" as const },
    { key: "other", label: "Решта", cards: 1, copies: 1, kind: "other" as const },
    { key: "none", label: "Інше", cards: 1, copies: 1, kind: "none" as const },
  ];
  it("колір з мапи для item; відсутній у мапі — з палітри; other/none не змінюються", () => {
    const base = toSlices(items);
    const s = toSlices(items, undefined, undefined, new Map([["a", "#123456"]]));
    expect(s[0].color).toBe("#123456");
    expect(s[1].color).toBe(base[1].color);
    expect(s[2].color).toBe(base[2].color);
    expect(s[3].color).toBe(base[3].color);
  });
  it("без мапи — як раніше", () => {
    expect(toSlices(items, undefined, undefined, undefined)).toEqual(toSlices(items));
  });
});
