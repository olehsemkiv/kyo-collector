import { describe, expect, it } from "vitest";
import {
  bucketSlices,
  countsLabel,
  largestRemainderPercents,
  percentLabel,
  plural,
  sortStatItems,
  toSlices,
  ALBUM_FORMS,
  MEMBER_FORMS,
  type StatItem,
} from "./slices";

function makeRng(seed: number) {
  let s = seed >>> 0;
  // mulberry32
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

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
  label: "Без альбому",
  cards,
  copies: cards,
  kind: "none",
});
const many = (n: number) => Array.from({ length: n }, (_, i) => item(`i${i}`, n - i));

describe("largestRemainderPercents (property, fixed PRNG)", () => {
  it("5000 випадкових масивів: сума 100, floor/floor+1, не від'ємні, монотонність", () => {
    const rnd = makeRng(20261206);
    for (let n = 0; n < 5000; n++) {
      const len = 1 + Math.floor(rnd() * 30);
      const scale = [3, 10, 100, 100000][Math.floor(rnd() * 4)];
      const values = Array.from({ length: len }, () =>
        rnd() < 0.2 ? 0 : Math.floor(rnd() * scale),
      );
      const total = values.reduce((a, b) => a + b, 0);
      const res = largestRemainderPercents(values);
      expect(res).toHaveLength(len);
      if (total === 0) {
        expect(res.every((x) => x === 0)).toBe(true);
        continue;
      }
      expect(res.reduce((a, b) => a + b, 0)).toBe(100);
      const bad: string[] = [];
      values.forEach((v, i) => {
        const fl = Math.floor((v * 100) / total);
        if (res[i] !== fl && res[i] !== fl + 1) bad.push(`floor ${values} @${i}`);
        if (v === 0 && res[i] !== 0) bad.push(`zero ${values} @${i}`);
        for (let j = 0; j < len; j++)
          if (v > values[j] && res[i] < res[j]) bad.push(`monotonic ${values} ${i}/${j}`);
      });
      expect(bad).toEqual([]);
    }
  });

  it("детермінізм: той самий ввід -> той самий вивід", () => {
    const v = [3, 3, 3, 1, 1, 7, 7];
    expect(largestRemainderPercents(v)).toEqual(largestRemainderPercents([...v]));
  });

  it("рівні залишки: перевага більшому значенню, потім першому індексу", () => {
    // 100/8: 12.5, 37.5, 50 -> залишки 4,4,0; +1 отримує більше значення (3)
    expect(largestRemainderPercents([1, 3, 4])).toEqual([12, 38, 50]);
    expect(largestRemainderPercents([3, 1, 4])).toEqual([38, 12, 50]);
    // повністю рівні: +1 першим за індексом
    expect(largestRemainderPercents([1, 1, 1, 1, 1, 1, 1])).toEqual([15, 15, 14, 14, 14, 14, 14]);
    expect(largestRemainderPercents([2, 2, 2])).toEqual([34, 33, 33]);
  });

  it("крайні випадки", () => {
    expect(largestRemainderPercents([0])).toEqual([0]);
    expect(largestRemainderPercents([0, 0, 0])).toEqual([0, 0, 0]);
    expect(largestRemainderPercents([0, 7, 0])).toEqual([0, 100, 0]);
    expect(largestRemainderPercents([100, 100])).toEqual([50, 50]);
    expect(largestRemainderPercents([-5, 5])).toEqual([0, 100]);
    expect(largestRemainderPercents([NaN, 5])).toEqual([0, 100]);
  });

  it("один величезний + багато крихітних", () => {
    const values = [1_000_000, ...Array.from({ length: 50 }, () => 1)];
    const res = largestRemainderPercents(values);
    expect(res.reduce((a, b) => a + b, 0)).toBe(100);
    expect(res[0]).toBe(100);
    expect(res.slice(1).every((x) => x === 0)).toBe(true);
  });

  it("багато крихітних, один великий, сума 100 і мітки «<1%»", () => {
    const values = [95, ...Array.from({ length: 5 }, () => 1)]; // 5 з 100 -> по 1%
    expect(largestRemainderPercents(values)).toEqual([95, 1, 1, 1, 1, 1]);
    const big = [10_000, 1, 1, 1];
    const p = largestRemainderPercents(big);
    expect(p.reduce((a, b) => a + b, 0)).toBe(100);
    const slices = toSlices(big.map((c, i) => item(`k${i}`, c)));
    expect(slices[0].percentLabel).toBe("100%");
    expect(slices[1].percentLabel).toBe("<1%");
  });
});

describe("percentLabel", () => {
  it("«<1%» лише для value>0 і percent 0", () => {
    expect(percentLabel(1, 0)).toBe("<1%");
    expect(percentLabel(0, 0)).toBe("0%");
    expect(percentLabel(1, 1)).toBe("1%");
    expect(percentLabel(1, 100)).toBe("100%");
  });
  it("toSlices: один сегмент = 100%, нульовий сегмент = 0%", () => {
    const one = toSlices([item("a", 5)]);
    expect(one[0].percent).toBe(100);
    expect(one[0].percentLabel).toBe("100%");
    expect(toSlices([])).toEqual([]);
    const z = toSlices([item("a", 0), item("b", 0)]);
    expect(z.map((s) => s.percentLabel)).toEqual(["0%", "0%"]);
  });
});

describe("bucketSlices (додаткові)", () => {
  it("рівно 8 / 9 / 20 без none", () => {
    expect(bucketSlices(many(8)).map((i) => i.kind)).not.toContain("other");
    const r9 = bucketSlices(many(9));
    expect(r9).toHaveLength(8);
    expect(r9[7]).toMatchObject({ kind: "other", label: "Інші (2 альбоми)" });
    const r20 = bucketSlices(many(20));
    expect(r20).toHaveLength(8);
    expect(r20[7]).toMatchObject({ kind: "other", label: "Інші (13 альбомів)" });
    expect(r20.filter((i) => i.kind === "item")).toHaveLength(7);
  });

  it("«Без альбому» рахується в ліміт 8 і не зливається, для 8/9/20 елементів", () => {
    for (const n of [7, 8, 9, 20]) {
      const r = bucketSlices([...many(n), none(1)]);
      expect(r.length).toBeLessThanOrEqual(8);
      expect(r.at(-1)!.kind).toBe("none");
      expect(r.filter((i) => i.kind === "none")).toHaveLength(1);
      const other = r.find((i) => i.kind === "other");
      if (n + 1 > 8) {
        expect(r).toHaveLength(8);
        expect(other!.label).toBe(`Інші (${n - 6} ${plural(n - 6, ALBUM_FORMS)})`);
      } else expect(other).toBeUndefined();
    }
  });

  it("8 звичайних + none -> 6 + «Інші (2 альбоми)» + none", () => {
    const r = bucketSlices([...many(8), none(3)]);
    expect(r).toHaveLength(8);
    expect(r[6].label).toBe("Інші (2 альбоми)");
    expect(r[7].kind).toBe("none");
  });

  it("K і українські множини для «Інших» (без none: n = K + 7)", () => {
    const cases: [number, string][] = [
      [2, "альбоми"],
      [3, "альбоми"],
      [4, "альбоми"],
      [5, "альбомів"],
      [11, "альбомів"],
      [12, "альбомів"],
      [14, "альбомів"],
      [21, "альбом"],
      [22, "альбоми"],
      [25, "альбомів"],
      [101, "альбом"],
      [111, "альбомів"],
    ];
    for (const [k, word] of cases) {
      const r = bucketSlices(many(k + 7));
      expect(r[7].label).toBe(`Інші (${k} ${word})`);
      expect(r[7].cards).toBe(Array.from({ length: k }, (_, i) => k - i).reduce((a, b) => a + b, 0));
    }
  });

  it("форми для учасниць", () => {
    const opts = { otherLabel: (k: number) => `Інші (${k} ${plural(k, MEMBER_FORMS)})` };
    expect(bucketSlices(many(8), opts).some((i) => i.kind === "other")).toBe(false);
    expect(bucketSlices(many(9), opts)[7].label).toBe("Інші (2 учасниці)");
    expect(bucketSlices(many(12), opts)[7].label).toBe("Інші (5 учасниць)");
    expect(bucketSlices(many(28), opts)[7].label).toBe("Інші (21 учасниця)");
  });

  it("нульові слайси відкидаються й не рахуються в ліміт", () => {
    const items = [...many(8), item("zero1", 0), item("zero2", 0), none(0)];
    const r = bucketSlices(items);
    expect(r).toHaveLength(8);
    expect(r.some((i) => i.key.startsWith("zero"))).toBe(false);
    expect(r.some((i) => i.kind === "other")).toBe(false);
    expect(r.some((i) => i.kind === "none")).toBe(false);
  });

  it("лічильник K не включає нульові", () => {
    const r = bucketSlices([...many(10), item("z", 0)]);
    expect(r[7].label).toBe("Інші (3 альбоми)");
  });

  it("стабільний порядок при рівних cards, незалежно від порядку вводу", () => {
    const base = Array.from({ length: 12 }, (_, i) =>
      item(`k${String(i).padStart(2, "0")}`, 4, { label: `Назва ${i % 3}`, year: i % 4 === 0 ? null : 2020 + (i % 4) }),
    );
    const rnd = makeRng(7);
    const expected = bucketSlices(base).map((i) => i.key);
    for (let n = 0; n < 50; n++) {
      const shuffled = [...base].sort(() => rnd() - 0.5);
      expect(bucketSlices(shuffled).map((i) => i.key)).toEqual(expected);
      expect(sortStatItems(shuffled).map((i) => i.key)).toEqual(sortStatItems(base).map((i) => i.key));
    }
  });

  it("не мутує вхідний масив", () => {
    const items = many(10);
    const copy = items.map((i) => ({ ...i }));
    bucketSlices(items);
    expect(items).toEqual(copy);
  });

  it("сума cards/copies зберігається (випадкові набори)", () => {
    const rnd = makeRng(99);
    for (let n = 0; n < 200; n++) {
      const len = Math.floor(rnd() * 25);
      const items: StatItem[] = Array.from({ length: len }, (_, i) =>
        item(`x${i}`, 1 + Math.floor(rnd() * 9), { copies: 1 + Math.floor(rnd() * 12) }),
      );
      if (rnd() < 0.5) items.push({ ...none(1 + Math.floor(rnd() * 5)), copies: 7 });
      const r = bucketSlices(items);
      expect(r.length).toBeLessThanOrEqual(8);
      expect(r.reduce((s, i) => s + i.cards, 0)).toBe(items.reduce((s, i) => s + i.cards, 0));
      expect(r.reduce((s, i) => s + i.copies, 0)).toBe(items.reduce((s, i) => s + i.copies, 0));
      const pct = largestRemainderPercents(r.map((i) => i.cards));
      if (r.length) expect(pct.reduce((a, b) => a + b, 0)).toBe(100);
    }
  });
});

describe("countsLabel", () => {
  const ns = [1, 2, 5, 11, 21, 22, 25, 111];
  it("картки: усі форми, копії приховано, коли рівні", () => {
    const expected = ["1 картка", "2 картки", "5 карток", "11 карток", "21 картка", "22 картки", "25 карток", "111 карток"];
    ns.forEach((n, i) => expect(countsLabel({ cards: n, copies: n })).toBe(expected[i]));
  });
  it("копії: усі форми, коли відрізняються", () => {
    const words = ["копія", "копії", "копій", "копій", "копія", "копії", "копій", "копій"];
    ns.forEach((n, i) =>
      expect(countsLabel({ cards: 200, copies: n })).toBe(`200 карток · ${n} ${words[i]}`),
    );
  });
  it("приклад із плану і 0", () => {
    expect(countsLabel({ cards: 71, copies: 73 })).toBe("71 картка · 73 копії");
    expect(countsLabel({ cards: 0, copies: 0 })).toBe("0 карток");
  });
});

describe("CARD_FORMS_GEN (родовий відмінок)", () => {
  it("розподіл 1 картки / 3 карток / 5 карток / 21 картки", async () => {
    const { plural, CARD_FORMS_GEN } = await import("./slices");
    expect(plural(1, CARD_FORMS_GEN)).toBe("картки");
    expect(plural(3, CARD_FORMS_GEN)).toBe("карток");
    expect(plural(5, CARD_FORMS_GEN)).toBe("карток");
    expect(plural(11, CARD_FORMS_GEN)).toBe("карток");
    expect(plural(21, CARD_FORMS_GEN)).toBe("картки");
  });
});
