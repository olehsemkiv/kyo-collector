import { afterEach, describe, expect, it, vi } from "vitest";
import { THEME_STORAGE_KEY } from "./theme-script";

// Без DOM-середовища: підміняємо useLayoutEffect, щоб виконати ефект напряму.
async function mount(stored: string | null) {
  vi.resetModules();
  let cleanup: void | (() => void);
  vi.doMock("react", () => ({
    useLayoutEffect: (fn: () => void | (() => void)) => {
      cleanup = fn();
    },
  }));
  const attrs = new Map<string, string>();
  const listeners = new Map<string, Set<(e: unknown) => void>>();
  let value = stored;
  vi.stubGlobal("window", {
    localStorage: { getItem: () => value },
    addEventListener: (t: string, l: (e: unknown) => void) => {
      if (!listeners.has(t)) listeners.set(t, new Set());
      listeners.get(t)!.add(l);
    },
    removeEventListener: (t: string, l: (e: unknown) => void) => void listeners.get(t)?.delete(l),
  });
  vi.stubGlobal("document", {
    documentElement: {
      setAttribute: (k: string, v: string) => void attrs.set(k, v),
      removeAttribute: (k: string) => void attrs.delete(k),
    },
  });
  const { ThemeController } = await import("./theme-controller");
  const out = ThemeController();
  return {
    out,
    attrs,
    listeners,
    setValue: (v: string | null) => void (value = v),
    emit: (e: unknown) => listeners.get("storage")?.forEach((l) => l(e)),
    unmount: () => (cleanup as () => void)(),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.doUnmock("react");
});

describe("ThemeController", () => {
  it("нічого не рендерить", async () => {
    expect((await mount("dark")).out).toBeNull();
  });
  it("при монтуванні повторно застосовує збережену тему", async () => {
    expect((await mount("dark")).attrs.get("data-theme")).toBe("dark");
  });
  it("storage для ключа теми синхронізує тему іншої вкладки", async () => {
    const m = await mount("light");
    m.setValue("dark");
    m.emit({ key: THEME_STORAGE_KEY });
    expect(m.attrs.get("data-theme")).toBe("dark");
    m.setValue("system");
    m.emit({ key: null });
    expect(m.attrs.has("data-theme")).toBe(false);
  });
  it("storage з чужим ключем ігнорується", async () => {
    const m = await mount("light");
    m.setValue("dark");
    m.emit({ key: "other" });
    expect(m.attrs.get("data-theme")).toBe("light");
  });
  it("при розмонтуванні слухач знімається", async () => {
    const m = await mount("light");
    m.unmount();
    expect(m.listeners.get("storage")?.size).toBe(0);
  });
});
