import { describe, expect, it } from "vitest";
import { SHOWCASE_LIMIT } from "./showcase";
import { showcaseLayout } from "./showcase-layout";

describe("showcaseLayout: додатково", () => {
  it("ліміт вітрини = 4 і quad відповідає йому", () => {
    expect(SHOWCASE_LIMIT).toBe(4);
    expect(showcaseLayout(SHOWCASE_LIMIT).mode).toBe("quad");
    expect(showcaseLayout(SHOWCASE_LIMIT + 1).mode).toBe("quad");
  });

  it("усі п'ять режимів дають непорожні класи, без дублікатів токенів", () => {
    for (let n = 0; n <= 4; n++) {
      const l = showcaseLayout(n);
      for (const c of [l.listClass, l.heroClass, l.itemClass]) {
        expect(c.trim().length).toBeGreaterThan(0);
        const t = c.split(/\s+/);
        expect(new Set(t).size).toBe(t.length);
      }
    }
  });

  it("класи не містять динамічних шматків (undefined/null/${)", () => {
    for (let n = 0; n <= 4; n++) {
      const l = showcaseLayout(n);
      expect(JSON.stringify(l)).not.toMatch(/undefined|null|\$\{|NaN/);
    }
  });

  it("0 і 1 однакові (solo); 2, 3, 4 — різні розкладки", () => {
    expect(showcaseLayout(0)).toEqual(showcaseLayout(1));
    const modes = [2, 3, 4].map((n) => showcaseLayout(n).mode);
    expect(new Set(modes).size).toBe(3);
  });

  it("лише trio має col-span на головній", () => {
    for (const n of [0, 1, 2, 4]) expect(showcaseLayout(n).heroClass).not.toContain("col-span");
  });

  it("у широкому режимі (>= @xl) pair/trio/quad стають flex-рядом", () => {
    for (const n of [2, 3, 4]) {
      const cls = showcaseLayout(n).listClass;
      expect(cls).toContain("@xl:flex");
      expect(cls).toContain("@xl:items-end");
    }
  });

  it("trio: на широкому головна повертається в потік (@xl:col-auto)", () => {
    expect(showcaseLayout(3).heroClass).toContain("@xl:col-auto");
  });
});
