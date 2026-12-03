import { describe, expect, it } from "vitest";
import { THEME_COLOR_DARK, THEME_COLOR_LIGHT } from "./theme-colors";
import { DEFAULT_THEME, THEME_SCRIPT, THEME_STORAGE_KEY, themeAttribute } from "./theme-script";

const colors: string[] = [];
function run(stored: string | null | "THROW", initialAttr?: string) {
  const attrs = new Map<string, string>();
  const metas = [{ setAttribute: (_: string, v: string) => void colors.push(v) }];
  if (initialAttr) attrs.set("data-theme", initialAttr);
  const document = {
    querySelectorAll: () => metas,
    documentElement: {
      setAttribute: (k: string, v: string) => void attrs.set(k, v),
      removeAttribute: (k: string) => void attrs.delete(k),
    },
  };
  const localStorage = {
    getItem: (key: string) => {
      if (stored === "THROW") throw new Error("denied");
      expect(key).toBe(THEME_STORAGE_KEY);
      return stored;
    },
  };
  expect(() => new Function("document", "localStorage", THEME_SCRIPT)(document, localStorage)).not.toThrow();
  return attrs.get("data-theme");
}

describe("THEME_SCRIPT", () => {
  it("явний вибір ставить data-theme", () => {
    expect(run("dark")).toBe("dark");
    expect(run("light", "dark")).toBe("light");
  });
  it("явний вибір одразу ставить theme-color; система не чіпає", () => {
    colors.length = 0;
    run("dark");
    run("light");
    run("system");
    expect(colors).toEqual([THEME_COLOR_DARK, THEME_COLOR_LIGHT]);
  });
  it('"system" знімає атрибут', () => {
    expect(run("system", "light")).toBeUndefined();
  });
  it("відсутнє або некоректне значення = тема за замовчуванням", () => {
    expect(run(null)).toBe(themeAttribute(DEFAULT_THEME));
    expect(run("purple")).toBe(themeAttribute(DEFAULT_THEME));
  });
  it("зламаний localStorage не кидає й не чіпає атрибут", () => {
    expect(run("THROW", "light")).toBe("light");
  });
  it("тема за замовчуванням — як у системі (без атрибута)", () => {
    expect(DEFAULT_THEME).toBe("system");
    expect(run(null, "dark")).toBeUndefined();
  });
});
