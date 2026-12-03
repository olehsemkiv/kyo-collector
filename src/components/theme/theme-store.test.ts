import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_THEME, THEME_STORAGE_KEY } from "./theme-script";
import { applyTheme, getServerTheme, readStoredTheme, setTheme, subscribeTheme } from "./theme-store";

type Listener = (e: unknown) => void;

function setup(opts: { stored?: string | null; broken?: boolean } = {}) {
  const attrs = new Map<string, string>();
  const listeners = new Map<string, Set<Listener>>();
  const store = new Map<string, string>();
  if (opts.stored != null) store.set(THEME_STORAGE_KEY, opts.stored);
  const win = {
    localStorage: {
      getItem: (k: string) => {
        if (opts.broken) throw new Error("denied");
        return store.get(k) ?? null;
      },
      setItem: (k: string, v: string) => {
        if (opts.broken) throw new Error("denied");
        store.set(k, v);
      },
    },
    addEventListener: (t: string, l: Listener) => {
      if (!listeners.has(t)) listeners.set(t, new Set());
      listeners.get(t)!.add(l);
    },
    removeEventListener: (t: string, l: Listener) => void listeners.get(t)?.delete(l),
    dispatchEvent: (e: { type: string }) => {
      listeners.get(e.type)?.forEach((l) => l(e));
      return true;
    },
  };
  vi.stubGlobal("window", win);
  vi.stubGlobal("Event", class { constructor(public type: string) {} });
  vi.stubGlobal("document", {
    documentElement: {
      setAttribute: (k: string, v: string) => void attrs.set(k, v),
      removeAttribute: (k: string) => void attrs.delete(k),
    },
  });
  const emit = (type: string, e: unknown) => listeners.get(type)?.forEach((l) => l(e));
  return { attrs, store, listeners, emit };
}

beforeEach(() => vi.unstubAllGlobals());
afterEach(() => vi.unstubAllGlobals());

describe("readStoredTheme", () => {
  it("повертає збережене валідне значення", () => {
    for (const t of ["light", "dark", "system"] as const) {
      setup({ stored: t });
      expect(readStoredTheme()).toBe(t);
    }
  });
  it("порожнє, некоректне (у т.ч. інший регістр) значення = тема за замовчуванням", () => {
    for (const v of [null, "", "purple", "DARK", " dark"]) {
      setup({ stored: v });
      expect(readStoredTheme()).toBe(DEFAULT_THEME);
    }
  });
  it("недоступний localStorage не кидає", () => {
    setup({ broken: true });
    expect(readStoredTheme()).toBe(DEFAULT_THEME);
  });
  it("getServerTheme збігається з DEFAULT_THEME (без hydration mismatch)", () => {
    expect(getServerTheme()).toBe(DEFAULT_THEME);
  });
});

describe("applyTheme", () => {
  it("light/dark ставлять атрибут, system знімає", () => {
    const { attrs } = setup();
    applyTheme("dark");
    expect(attrs.get("data-theme")).toBe("dark");
    applyTheme("light");
    expect(attrs.get("data-theme")).toBe("light");
    applyTheme("system");
    expect(attrs.has("data-theme")).toBe(false);
  });
});

describe("setTheme", () => {
  it("пише в localStorage, ставить атрибут і сповіщає підписників", () => {
    const { attrs, store } = setup();
    const cb = vi.fn();
    subscribeTheme(cb);
    setTheme("dark");
    expect(store.get(THEME_STORAGE_KEY)).toBe("dark");
    expect(attrs.get("data-theme")).toBe("dark");
    expect(cb).toHaveBeenCalledTimes(1);
  });
  it("недоступний localStorage: не кидає, тема все одно застосовується й підписники сповіщені", () => {
    const { attrs } = setup({ broken: true });
    const cb = vi.fn();
    subscribeTheme(cb);
    expect(() => setTheme("light")).not.toThrow();
    expect(attrs.get("data-theme")).toBe("light");
    expect(cb).toHaveBeenCalledTimes(1);
  });
});

describe("subscribeTheme: storage між вкладками", () => {
  it("реагує на ключ теми й на key=null (clear), ігнорує чужі ключі", () => {
    const { emit } = setup();
    const cb = vi.fn();
    subscribeTheme(cb);
    emit("storage", { key: THEME_STORAGE_KEY });
    emit("storage", { key: null });
    emit("storage", { key: "other" });
    expect(cb).toHaveBeenCalledTimes(2);
  });
  it("відписка знімає обидва слухачі", () => {
    const { listeners, emit } = setup();
    const cb = vi.fn();
    const off = subscribeTheme(cb);
    off();
    emit("storage", { key: THEME_STORAGE_KEY });
    expect([...listeners.values()].every((s) => s.size === 0)).toBe(true);
    expect(cb).not.toHaveBeenCalled();
  });
});

describe("syncThemeColor", () => {
  it("явна тема фарбує обидва meta, система повертає кожному своє", async () => {
    const { syncThemeColor } = await import("./theme-store");
    const { THEME_COLOR_DARK, THEME_COLOR_LIGHT } = await import("./theme-colors");
    const metas = [
      { media: "(prefers-color-scheme: light)", content: "" },
      { media: "(prefers-color-scheme: dark)", content: "" },
    ];
    vi.stubGlobal("document", { querySelectorAll: () => metas });
    syncThemeColor("dark");
    expect(metas.map((m) => m.content)).toEqual([THEME_COLOR_DARK, THEME_COLOR_DARK]);
    syncThemeColor("light");
    expect(metas.map((m) => m.content)).toEqual([THEME_COLOR_LIGHT, THEME_COLOR_LIGHT]);
    syncThemeColor(undefined);
    expect(metas.map((m) => m.content)).toEqual([THEME_COLOR_LIGHT, THEME_COLOR_DARK]);
    vi.unstubAllGlobals();
  });
});

describe("syncThemeColor: відсутні meta", () => {
  it("не кидає без meta й без querySelectorAll", async () => {
    const { syncThemeColor } = await import("./theme-store");
    vi.stubGlobal("document", { querySelectorAll: () => [] });
    expect(() => syncThemeColor("dark")).not.toThrow();
    vi.stubGlobal("document", {});
    expect(() => syncThemeColor(undefined)).not.toThrow();
    vi.unstubAllGlobals();
  });
  it("applyTheme також синхронізує meta", async () => {
    const { applyTheme } = await import("./theme-store");
    const { THEME_COLOR_DARK } = await import("./theme-colors");
    const metas = [{ media: "(prefers-color-scheme: light)", content: "" }];
    vi.stubGlobal("document", {
      documentElement: { setAttribute() {}, removeAttribute() {} },
      querySelectorAll: () => metas,
    });
    applyTheme("dark");
    expect(metas[0].content).toBe(THEME_COLOR_DARK);
    vi.unstubAllGlobals();
  });
});
