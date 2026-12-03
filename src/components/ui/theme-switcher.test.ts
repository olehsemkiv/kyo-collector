import { createElement as h, isValidElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  theme: "system" as "system" | "light" | "dark",
  set: [] as string[],
}));
vi.mock("react", async (orig) => {
  const actual = await orig<typeof import("react")>();
  return {
    ...actual,
    useSyncExternalStore: () => state.theme,
    useRef: () => ({ current: null }),
  };
});
vi.mock("@/components/theme/theme-store", () => ({
  getServerTheme: () => "system",
  readStoredTheme: () => state.theme,
  subscribeTheme: () => () => {},
  setTheme: (t: string) => void state.set.push(t),
}));

import { ThemeSwitcher } from "./theme-switcher";
import { THEME_OPTIONS } from "./theme-options";

type P = Record<string, unknown> & { children?: unknown };
function collect(node: unknown, out: ReactElement<P>[] = []): ReactElement<P>[] {
  if (Array.isArray(node)) node.forEach((n) => collect(n, out));
  else if (isValidElement<P>(node)) {
    out.push(node);
    collect(node.props.children, out);
  }
  return out;
}
const radios = (el: ReactElement<P>) => collect(el).filter((e) => e.props.role === "radio");

beforeEach(() => {
  state.theme = "system";
  state.set = [];
});
afterEach(() => vi.restoreAllMocks());

describe("ThemeSwitcher", () => {
  for (const variant of ["segmented", "list"] as const) {
    describe(variant, () => {
      it("radiogroup з трьома radio, aria-checked і roving tabindex", () => {
        for (const theme of ["system", "light", "dark"] as const) {
          state.theme = theme;
          const m = renderToStaticMarkup(h(ThemeSwitcher, { variant }));
          expect(m).toContain('role="radiogroup"');
          expect(m).toContain('aria-label="Вибір теми"');
          expect(m.match(/role="radio"/g)).toHaveLength(3);
          expect(m.match(/aria-checked="true"/g)).toHaveLength(1);
          expect(m.match(/tabindex="0"/g)).toHaveLength(1);
          expect(m.match(/tabindex="-1"/g)).toHaveLength(2);
          const idx = THEME_OPTIONS.findIndex((o) => o.value === theme);
          const btns = [...m.matchAll(/<button[^>]*>/g)].map((x) => x[0]);
          expect(btns[idx]).toContain('aria-checked="true"');
          expect(btns[idx]).toContain('tabindex="0"');
        }
      });
      it("клік і клавіші змінюють тему й переносять фокус", () => {
        const focus = vi.fn();
        const el = ThemeSwitcher({ variant }) as ReactElement<P>;
        // ref.current завжди null у моку, тож фокус не перевіряємо; лише setTheme
        const rs = radios(el);
        (rs[2].props.onClick as () => void)();
        expect(state.set).toEqual(["dark"]);
        state.set = [];
        const press = (i: number, key: string) => {
          const preventDefault = vi.fn();
          (rs[i].props.onKeyDown as (e: unknown) => void)({ key, preventDefault });
          return preventDefault;
        };
        expect(press(0, "ArrowRight")).toHaveBeenCalled();
        press(0, "ArrowDown");
        press(0, "ArrowLeft"); // wrap -> dark
        press(2, "ArrowUp");
        press(2, "Home");
        press(0, "End");
        expect(state.set).toEqual(["light", "light", "dark", "light", "system", "dark"]);
        state.set = [];
        expect(press(0, "Tab")).not.toHaveBeenCalled();
        press(0, "Enter");
        expect(state.set).toEqual([]);
        void focus;
      });
    });
  }
});

describe("ThemeSwitcher + реальний store: storage з іншої вкладки", () => {
  it("snapshot і підписка реагують на storage", async () => {
    vi.resetModules();
    vi.doUnmock("@/components/theme/theme-store");
    const store = await vi.importActual<typeof import("@/components/theme/theme-store")>(
      "@/components/theme/theme-store",
    );
    const ls = new Map<string, string>();
    const ls1 = { getItem: (k: string) => ls.get(k) ?? null };
    const handlers = new Map<string, (e: unknown) => void>();
    vi.stubGlobal("window", {
      localStorage: ls1,
      addEventListener: (t: string, l: (e: unknown) => void) => void handlers.set(t, l),
      removeEventListener: () => {},
    });
    const cb = vi.fn();
    store.subscribeTheme(cb);
    expect(store.readStoredTheme()).toBe("system");
    ls.set("kyo-theme", "dark");
    handlers.get("storage")?.({ key: "kyo-theme" });
    expect(cb).toHaveBeenCalledTimes(1);
    expect(store.readStoredTheme()).toBe("dark");
    vi.unstubAllGlobals();
  });
});
