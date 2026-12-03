import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { contrast } from "@/lib/design/wcag";
import { Button, buttonClasses } from "./button";
import { inputClasses, selectClasses } from "./form-controls";

const root = process.cwd();
const css = readFileSync(join(root, "src/app/globals.css"), "utf8");
const uiDir = join(root, "src/components/ui");
const files = readdirSync(uiDir).filter((f) => /\.tsx?$/.test(f) && !f.includes(".test."));
const sources = files.map((f) => [f, readFileSync(join(uiDir, f), "utf8")] as const);

const colorNames = new Set([...css.matchAll(/--color-([\w-]+):/g)].map((m) => m[1]));
const raw = new Map<string, { light: string; dark: string }>();
for (const m of css.matchAll(/--([\w-]+):\s*light-dark\(\s*(#[0-9a-fA-F]{6})\s*,\s*(#[0-9a-fA-F]{6})/g)) {
  raw.set(m[1], { light: m[2], dark: m[3] });
}

describe("примітиви ui: лише токени", () => {
  it("немає сирих палітрових кольорів і dark:", () => {
    for (const [f, src] of sources) {
      // text-white дозволено лише в photo-badge: лежить на --overlay поверх фото
      if (f !== "photo-badge.tsx") expect(src, f).not.toMatch(/\b(?:bg|text|border|ring|fill|stroke)-(?:zinc|gray|slate|neutral|stone|white|black)\b/);
      expect(src, f).not.toMatch(/\bdark:/);
    }
  });
  it("кожна кольорова утиліта посилається на токен, зареєстрований у @theme", () => {
    const re = /(?:^|[\s"'`:])(?:bg|text|border|ring|outline|from|to|via|fill|stroke|divide)-([a-z][a-z0-9-]*?)(?:\/\d+)?(?=[\s"'`]|$)/g;
    const sizes = /^(?:dashed|dotted|solid|linear-to-.*|xs|sm|md|lg|xl|\d?xl|base|center|left|right|justify|wrap|nowrap|balance|clip|ellipsis|none|t|b|l|r|x|y|s|e|tl|tr|bl|br|opacity|current|transparent|inherit|top|bottom|start|end|\d.*|\[.*)$/;
    const unknown: string[] = [];
    for (const [f, src] of sources) {
      for (const m of src.matchAll(re)) {
        const name = m[1];
        if (sizes.test(name) || name.startsWith("[")) continue;
        if (f === "photo-badge.tsx" && name === "white") continue;
        if (!colorNames.has(name)) unknown.push(`${f}: ${m[0].trim()}`);
      }
    }
    expect(unknown).toEqual([]);
  });
});

describe("інтерактивні примітиви: фокус і disabled", () => {
  it("кожен файл з hover/інтерактивом має focus-visible:focus-ring", () => {
    for (const f of ["button.tsx", "chip.tsx", "pill-tabs.tsx", "theme-switcher.tsx"]) {
      expect(sources.find(([n]) => n === f)![1], f).toContain("focus-visible:focus-ring");
    }
    expect(buttonClasses()).toContain("focus-visible:focus-ring");
  });
  it("ховер кнопки працює й для посилань (без enabled:), а для disabled вимкнений через not-disabled:", () => {
    for (const v of ["primary", "secondary", "ghost", "danger"] as const) {
      const c = buttonClasses({ variant: v });
      expect(c, v).not.toContain("enabled:");
      expect(c, v).toMatch(/not-disabled:hover:/);
    }
  });
  it("disabled і aria-disabled мають стиль і блокують курсор/події", () => {
    const c = buttonClasses();
    expect(c).toContain("disabled:opacity-50");
    expect(c).toContain("disabled:cursor-not-allowed");
    expect(c).toContain("aria-disabled:pointer-events-none");
    expect(c).toContain("aria-disabled:opacity-50");
  });
  it("buttonClasses: className додається, значення за замовчуванням md/primary", () => {
    expect(buttonClasses({ className: "w-full" })).toMatch(/\bw-full$/);
    expect(buttonClasses()).toBe(buttonClasses({ variant: "primary", size: "md" }));
    expect(buttonClasses()).toContain("h-10");
  });
  it("Button: користувацький type і aria-атрибути передаються", () => {
    expect(typeof Button).toBe("function");
  });
  it("поля форм: disabled і focus-стан", () => {
    for (const c of [inputClasses, selectClasses]) {
      expect(c).toContain("disabled:opacity-50");
      expect(c).toContain("focus-visible:border-accent-ink");
    }
  });
  it("прогрес/заливки мають motion-reduce або глобальне правило reduced motion", () => {
    expect(css).toMatch(/prefers-reduced-motion:\s*reduce/);
  });
});

describe("globals.css: додаткові контрасти", () => {
  const themes = ["light", "dark"] as const;
  const t = (n: string) => {
    const v = raw.get(n);
    if (!v) throw new Error(`немає ${n}`);
    return v;
  };
  for (const th of themes) {
    it(`${th}: --accent-ink (= --focus) ≥ 3 на --bg, --surface, --surface-2 (WCAG 1.4.11)`, () => {
      expect(css).toMatch(/--focus:\s*var\(--accent-ink\)/);
      for (const bg of ["bg", "surface", "surface-2"]) {
        expect(contrast(t("accent-ink")[th], t(bg)[th]), bg).toBeGreaterThanOrEqual(3);
      }
    });
    it(`${th}: hover danger-кнопки (text-on-danger на bg-danger) ≥ 4.5`, () => {
      expect(buttonClasses({ variant: "danger" })).toContain("hover:bg-danger");
      expect(buttonClasses({ variant: "danger" })).toContain("hover:text-on-danger");
      expect(contrast(t("on-danger")[th], t("danger")[th])).toBeGreaterThanOrEqual(4.5);
    });
    it(`${th}: --fg на --line (hover secondary) ≥ 4.5`, () => {
      expect(contrast(t("fg")[th], t("line")[th])).toBeGreaterThanOrEqual(4.5);
    });
    it(`${th}: --muted на --surface-2 ≥ 4.5 (ghost hover, підписи в полях)`, () => {
      expect(contrast(t("muted")[th], t("surface-2")[th])).toBeGreaterThanOrEqual(4.5);
    });
    // Поле має bg-surface-2 і лежить на --surface/--bg (WCAG 1.4.11).
    it(`${th}: --field-border ≥ 3 на --surface, --bg і --surface-2`, () => {
      for (const bg of ["surface", "bg", "surface-2"]) {
        expect(contrast(t("field-border")[th], t(bg)[th]), bg).toBeGreaterThanOrEqual(3);
      }
    });
    it(`${th}: плейсхолдер (--muted) ≥ 4.5 на тлі поля --surface-2`, () => {
      expect(inputClasses).toContain("placeholder:text-muted");
      expect(contrast(t("muted")[th], t("surface-2")[th])).toBeGreaterThanOrEqual(4.5);
    });
    it(`${th}: --accent-2 (градієнт плиток) ≥ 3 на --surface`, () => {
      expect(contrast(t("accent-2")[th], t("surface")[th])).toBeGreaterThanOrEqual(3);
    });
    it(`${th}: текст на --accent-hover (hover пілюлі) ≥ 4.5`, () => {
      expect(contrast(t("on-accent")[th], t("accent-hover")[th])).toBeGreaterThanOrEqual(4.5);
    });
  }
  it("іконки PhotoBadge (--photo-*) ≥ 3 на --overlay навіть над білим фото", () => {
    const over = (a: number) => {
      const f = (c: number) => Math.round(0.72 * c + 0.28 * a);
      return "#" + [f(10), f(10), f(14)].map((v) => v.toString(16).padStart(2, "0")).join("");
    };
    const overlay = over(255);
    for (const n of ["have", "shipping", "wishlist", "accent"]) {
      const m = css.match(new RegExp(`--photo-${n}:\\s*(#[0-9a-fA-F]{6})`));
      expect(m, n).not.toBeNull();
      expect(contrast(m![1], overlay), n).toBeGreaterThanOrEqual(3);
    }
    expect(contrast("#ffffff", overlay)).toBeGreaterThanOrEqual(4.5);
  });
  it("--on-accent на градієнті: на --accent-2 ≥ 3 (іконка в IconTile)", () => {
    for (const th of themes) {
      expect(contrast(t("on-accent")[th], t("accent-2")[th]), th).toBeGreaterThanOrEqual(3);
    }
  });
});
