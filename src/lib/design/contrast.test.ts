import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CHART_SURFACES } from "@/lib/stats/palette";
import { contrast } from "./wcag";

const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");

// --token: light-dark(#aaaaaa, #bbbbbb);
const tokens = new Map<string, { light: string; dark: string }>();
for (const m of css.matchAll(
  /--([\w-]+):\s*light-dark\(\s*(#[0-9a-fA-F]{6})\s*,\s*(#[0-9a-fA-F]{6})\s*\)/g,
)) {
  tokens.set(m[1], { light: m[2], dark: m[3] });
}
// --alias: var(--other);
for (const m of css.matchAll(/--([\w-]+):\s*var\(--([\w-]+)\)\s*;/g)) {
  const target = tokens.get(m[2]);
  if (target && !tokens.has(m[1])) tokens.set(m[1], target);
}

function pair(fg: string, bg: string, theme: "light" | "dark") {
  const a = tokens.get(fg);
  const b = tokens.get(bg);
  if (!a || !b) throw new Error(`Немає токена ${!a ? fg : bg}`);
  return contrast(a[theme], b[theme]);
}

const themes = ["light", "dark"] as const;

describe("діаграми", () => {
  it("CHART_SURFACES збігається з --surface у світлій і темній темі", () => {
    expect(CHART_SURFACES.light.toLowerCase()).toBe(tokens.get("surface")!.light.toLowerCase());
    expect(CHART_SURFACES.dark.toLowerCase()).toBe(tokens.get("surface")!.dark.toLowerCase());
  });
});

describe("globals.css: токени", () => {
  it("містить усі ключові токени", () => {
    for (const t of [
      "bg", "surface", "surface-2", "field-border", "on-danger", "line", "line-strong", "fg", "muted", "subtle",
      "accent", "on-accent", "accent-ink", "accent-soft",
      "have", "have-ink", "have-soft", "shipping", "shipping-ink", "shipping-soft",
      "wishlist", "wishlist-ink", "wishlist-soft", "danger", "danger-ink", "danger-soft",
      "warning-ink", "warning-soft", "progress-low", "progress-mid", "progress-high",
      "stage-a", "stage-b", "stage-glow-1", "stage-glow-2", "stage-fg", "stage-muted", "stage-ring",
    ]) {
      expect(tokens.has(t), t).toBe(true);
    }
  });
});

for (const theme of themes) {
  describe(`контраст, тема ${theme}`, () => {
    for (const bg of ["surface", "bg", "surface-2"]) {
      it(`--fg на --${bg} ≥ 4.5`, () => expect(pair("fg", bg, theme)).toBeGreaterThanOrEqual(4.5));
    }
    for (const bg of ["surface", "bg"]) {
      it(`--muted на --${bg} ≥ 4.5`, () => expect(pair("muted", bg, theme)).toBeGreaterThanOrEqual(4.5));
    }
    it("--on-accent на --accent ≥ 4.5", () =>
      expect(pair("on-accent", "accent", theme)).toBeGreaterThanOrEqual(4.5));
    it("--on-accent на --accent-hover ≥ 4.5", () =>
      expect(pair("on-accent", "accent-hover", theme)).toBeGreaterThanOrEqual(4.5));
    it("--accent-ink на --surface і --bg ≥ 4.5", () => {
      expect(pair("accent-ink", "surface", theme)).toBeGreaterThanOrEqual(4.5);
      expect(pair("accent-ink", "bg", theme)).toBeGreaterThanOrEqual(4.5);
    });
    it("--accent-ink на --accent-soft ≥ 4.5", () =>
      expect(pair("accent-ink", "accent-soft", theme)).toBeGreaterThanOrEqual(4.5));
    it("--muted на --accent-soft ≥ 4.5 (неактивні елементи на тлі вибраного/ховера)", () =>
      expect(pair("muted", "accent-soft", theme)).toBeGreaterThanOrEqual(4.5));
    it("--subtle (іконки, плейсхолдери) ≥ 3 на --surface", () =>
      expect(pair("subtle", "surface", theme)).toBeGreaterThanOrEqual(3));
    it("--accent (нетекстовий) ≥ 3 на --surface", () =>
      expect(pair("accent", "surface", theme)).toBeGreaterThanOrEqual(3));
    it("--line-strong помітно відрізняється від --surface (≥ 1.4, декоративна рамка)", () =>
      expect(pair("line-strong", "surface", theme)).toBeGreaterThanOrEqual(1.4));
    for (const s of ["have", "shipping", "wishlist", "danger"]) {
      it(`--${s}-ink на --${s}-soft і --surface ≥ 4.5`, () => {
        expect(pair(`${s}-ink`, `${s}-soft`, theme)).toBeGreaterThanOrEqual(4.5);
        expect(pair(`${s}-ink`, "surface", theme)).toBeGreaterThanOrEqual(4.5);
      });
      it(`--${s} (іконка/заливка) ≥ 3 на --surface`, () =>
        expect(pair(s, "surface", theme)).toBeGreaterThanOrEqual(3));
    }
    for (const s of ["low", "mid", "high"]) {
      it(`--progress-${s} (нетекстова смуга) ≥ 3 на --surface`, () =>
        expect(pair(`progress-${s}`, "surface", theme)).toBeGreaterThanOrEqual(3));
    }
    it("--warning-ink на --warning-soft ≥ 4.5", () =>
      expect(pair("warning-ink", "warning-soft", theme)).toBeGreaterThanOrEqual(4.5));
    for (const bg of ["stage-a", "stage-b", "stage-glow-1", "stage-glow-2"]) {
      it(`сцена: --stage-fg і --stage-muted на --${bg} ≥ 4.5`, () => {
        expect(pair("stage-fg", bg, theme)).toBeGreaterThanOrEqual(4.5);
        expect(pair("stage-muted", bg, theme)).toBeGreaterThanOrEqual(4.5);
      });
      it(`сцена: кільце фокусу (--accent-ink) на --${bg} ≥ 3`, () =>
        expect(pair("accent-ink", bg, theme)).toBeGreaterThanOrEqual(3));
    }
    for (const bg of ["stage-a", "stage-b"]) {
      it(`сцена: --stage-ring на --${bg} ≥ 1.4 (декоративна межа)`, () =>
        expect(pair("stage-ring", bg, theme)).toBeGreaterThanOrEqual(1.4));
    }
  });
}

describe("progress-fill", () => {
  it("утиліта існує й використовує --progress та три токени", () => {
    const m = css.match(/@utility progress-fill\s*\{[^}]*\}/);
    expect(m).not.toBeNull();
    for (const v of ["--progress)", "--progress-low", "--progress-mid", "--progress-high"]) {
      expect(m![0]).toContain(v);
    }
  });
});

// Банер профілю: токени не залежать від теми (звичайний hex у :root).
const hero = new Map<string, string>();
for (const m of css.matchAll(/--(hero-[\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) hero.set(m[1], m[2]);

describe("банер профілю (--hero-*)", () => {
  const bgs = ["hero-a", "hero-b", "hero-glow"];
  it("усі токени є", () => {
    for (const t of ["hero-a", "hero-b", "hero-glow", "hero-fg", "hero-muted", "hero-line", "hero-focus"]) {
      expect(hero.has(t), t).toBe(true);
    }
  });
  for (const bg of bgs) {
    it(`--hero-fg і --hero-muted на --${bg} ≥ 4.5`, () => {
      expect(contrast(hero.get("hero-fg")!, hero.get(bg)!)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(hero.get("hero-muted")!, hero.get(bg)!)).toBeGreaterThanOrEqual(4.5);
    });
  }
  it("--hero-fg і --hero-muted на найгіршому композиті скриму поверх білого ≥ 4.5", () => {
    const m = css.match(/--hero-scrim:\s*rgb\(\s*(\d+)\s+(\d+)\s+(\d+)\s*\/\s*([\d.]+)\s*\)/);
    expect(m).toBeTruthy();
    const alpha = Number(m![4]);
    const mix = [m![1], m![2], m![3]]
      .map((c) => Math.round(Number(c) * alpha + 255 * (1 - alpha)))
      .map((v) => v.toString(16).padStart(2, "0"))
      .join("");
    const worst = `#${mix}`;
    expect(contrast(hero.get("hero-fg")!, worst)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(hero.get("hero-muted")!, worst)).toBeGreaterThanOrEqual(4.5);
  });
  it("--hero-line ≥ 1.4 до --hero-a (декоративна межа)", () =>
    expect(contrast(hero.get("hero-line")!, hero.get("hero-a")!)).toBeGreaterThanOrEqual(1.4));
  it("фокус на банері ≥ 3 до --hero-a і --hero-b", () => {
    for (const bg of ["hero-a", "hero-b"]) {
      expect(contrast(hero.get("hero-focus")!, hero.get(bg)!)).toBeGreaterThanOrEqual(3);
    }
  });
});
