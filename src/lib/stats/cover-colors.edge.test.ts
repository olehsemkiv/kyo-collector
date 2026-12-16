import { describe, expect, it } from "vitest";
import { contrast } from "@/lib/design/wcag";
import { deltaE, hexToOk, toHex } from "@/lib/color/oklab";
import { assignSliceColors, chartColorFromCover, MIN_CONTRAST, MIN_DELTA_E } from "./cover-colors";
import { CHART_COLORS, CHART_SURFACES, COLOR_NONE, COLOR_OTHER } from "./palette";

const item = (key: string) => ({ key, kind: "item" as const });
const okContrast = (c: string) =>
  contrast(c, CHART_SURFACES.light) >= MIN_CONTRAST && contrast(c, CHART_SURFACES.dark) >= MIN_CONTRAST;

describe("chartColorFromCover: сітка по всьому sRGB", () => {
  it("кожен непорожній результат має контраст ≥ 3:1 до обох поверхонь", () => {
    const steps = [0, 51, 102, 153, 204, 255];
    let produced = 0;
    for (const r of steps) for (const g of steps) for (const b of steps) {
      const hex = toHex({ r, g, b });
      const out = chartColorFromCover(hex);
      if (out === null) continue;
      produced++;
      expect(out, hex).toMatch(/^#[0-9a-f]{6}$/);
      expect(okContrast(out), `${hex} -> ${out}`).toBe(true);
    }
    expect(produced).toBeGreaterThan(100);
  });
  it("крайні: жовтий темнішає, темно-синій світлішає, але лишаються кольоровими", () => {
    const y = chartColorFromCover("#ffff00")!;
    const n = chartColorFromCover("#000080")!;
    expect(hexToOk(y)!.L).toBeLessThan(hexToOk("#ffff00")!.L);
    expect(hexToOk(n)!.L).toBeGreaterThan(hexToOk("#000080")!.L);
    expect(Math.hypot(hexToOk(y)!.a, hexToOk(y)!.b)).toBeGreaterThan(0.04);
    expect(Math.hypot(hexToOk(n)!.a, hexToOk(n)!.b)).toBeGreaterThan(0.04);
  });
  it("майже сірі й чорно-білі -> null; верхній регістр hex не ламає", () => {
    for (const c of ["#fafafa", "#0a0a0a", "#7f7f80", "#b0b0b2"]) expect(chartColorFromCover(c), c).toBeNull();
    expect(chartColorFromCover("#FF3030")).toBe(chartColorFromCover("#ff3030"));
  });
  it("тон зберігається в межах кількох градусів (синій лишається синім)", () => {
    const a = hexToOk("#2040ff")!;
    const b = hexToOk(chartColorFromCover("#2040ff")!)!;
    const hue = (o: { a: number; b: number }) => Math.atan2(o.b, o.a);
    expect(Math.abs(hue(a) - hue(b))).toBeLessThan(0.15);
  });
});

describe("assignSliceColors: сусіди й межі", () => {
  it("6 однакових обкладинок -> усі різні, ΔE між усіма парами ≥ порогу", () => {
    const keys = Array.from({ length: 6 }, (_, i) => `a${i}`);
    const m = assignSliceColors(keys.map(item), new Map(keys.map((k) => [k, "#e0301e"])));
    const vals = keys.map((k) => m.get(k)!);
    for (let i = 0; i < vals.length; i++) {
      expect(okContrast(vals[i]) || (CHART_COLORS as readonly string[]).includes(vals[i])).toBe(true);
      for (let j = i + 1; j < vals.length; j++) {
        expect(deltaE(hexToOk(vals[i])!, hexToOk(vals[j])!), `${i}/${j}`).toBeGreaterThanOrEqual(MIN_DELTA_E - 1e-9);
      }
    }
  });
  it("більше шматків, ніж кольорів палітри: кожен отримує колір, без винятків", () => {
    const keys = Array.from({ length: CHART_COLORS.length + 6 }, (_, i) => `n${i}`);
    const m = assignSliceColors(keys.map(item), new Map());
    expect(m.size).toBe(keys.length);
    for (const v of m.values()) expect(v).toMatch(/^#[0-9a-f]{6}$/i);
  });
  it("колір, близький до «Інше»/«Решта», усувається", () => {
    for (const n of [COLOR_NONE, COLOR_OTHER]) {
      const m = assignSliceColors([item("a")], new Map([["a", n]]));
      // сірий -> null -> палітра
      expect(deltaE(hexToOk(m.get("a")!)!, hexToOk(n)!)).toBeGreaterThanOrEqual(MIN_DELTA_E - 1e-9);
    }
  });
  it("порожні вхід і мапа", () => {
    expect(assignSliceColors([], new Map()).size).toBe(0);
  });
  it("порядок незалежних шматків: перший зберігає свій колір, не залежить від наступних", () => {
    const covers = new Map([["a", "#3050e0"], ["b", "#3050e0"]]);
    const solo = assignSliceColors([item("a")], covers).get("a");
    const pair = assignSliceColors([item("a"), item("b")], covers).get("a");
    expect(pair).toBe(solo);
  });
  it("невідомі ключі в мапі ігноруються", () => {
    const m = assignSliceColors([item("a")], new Map([["zzz", "#ff0000"]]));
    expect([...m.keys()]).toEqual(["a"]);
  });
});
