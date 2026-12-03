import { describe, expect, it } from "vitest";
import { DEFAULT_THEME, THEME_SCRIPT, THEME_STORAGE_KEY, themeAttribute } from "./theme-script";

function run(stored: string | null | "THROW", initialAttr?: string) {
  const attrs = new Map<string, string>();
  if (initialAttr) attrs.set("data-theme", initialAttr);
  const document = {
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
  it("до 7f тема за замовчуванням світла", () => {
    expect(DEFAULT_THEME).toBe("light");
  });
});
