import { describe, expect, it } from "vitest";
import { interceptHref, shouldBlockTraverse, type ClickInfo, type NavigateInfo } from "./leave-guard";

const click: ClickInfo = { button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, defaultPrevented: false };
const cur = { origin: "https://kyo.test", pathname: "/cards/new", search: "" };
const a = (href: string, extra: Partial<{ target: string; download: boolean }> = {}) => ({
  href,
  target: "",
  download: false,
  ...extra,
});

describe("interceptHref: прогалини", () => {
  it("права кнопка (2) та інші button != 0 -> null", () => {
    for (const button of [1, 2, 3, 4]) expect(interceptHref({ ...click, button }, a("/x"), cur)).toBeNull();
  });
  it("комбінації модифікаторів -> null", () => {
    expect(interceptHref({ ...click, ctrlKey: true, shiftKey: true }, a("/x"), cur)).toBeNull();
    expect(interceptHref({ ...click, metaKey: true, altKey: true }, a("/x"), cur)).toBeNull();
  });
  it.each(["_blank", "_top", "_parent", "named-frame"])("target=%s -> null", (target) => {
    expect(interceptHref(click, a("/x", { target }), cur)).toBeNull();
  });
  it("порожній target перехоплюється", () => {
    expect(interceptHref(click, a("/x", { target: "" }), cur)).toBe("/x");
  });
  it("зовнішні схеми й протоколи -> null", () => {
    for (const h of [
      "https://evil.test/x",
      "http://kyo.test/x", // інша схема = інший origin
      "https://kyo.test:8443/x", // інший порт
      "https://sub.kyo.test/x",
      "//other.test/x",
      "mailto:a@b.c",
      "tel:+380",
      "javascript:void(0)",
      "data:text/plain,hi",
    ])
      expect(interceptHref(click, a(h), cur), h).toBeNull();
  });
  it("невалідний URL -> null (не кидає)", () => {
    expect(() => interceptHref(click, a("http://[bad"), cur)).not.toThrow();
    expect(interceptHref(click, a("http://[bad"), cur)).toBeNull();
  });
  it("порожній href = поточна сторінка -> null", () => {
    expect(interceptHref(click, a(""), cur)).toBeNull();
  });
  it("якір на тій самій сторінці -> null; абсолютний і відносний", () => {
    expect(interceptHref(click, a("#catalog-matches"), cur)).toBeNull();
    expect(interceptHref(click, a("https://kyo.test/cards/new#x"), cur)).toBeNull();
    expect(interceptHref(click, a("?"), cur)).toBeNull();
  });
  it("той самий шлях з тим самим search -> null; з іншим search -> перехоплює", () => {
    const c = { ...cur, search: "?g=1" };
    expect(interceptHref(click, a("/cards/new?g=1"), c)).toBeNull();
    expect(interceptHref(click, a("/cards/new?g=2"), c)).toBe("/cards/new?g=2");
    expect(interceptHref(click, a("/cards/new"), c)).toBe("/cards/new");
  });
  it("trailing slash — інший шлях (перехоплюється)", () => {
    expect(interceptHref(click, a("/cards/new/"), cur)).toBe("/cards/new/");
  });
  it("кореневий шлях і query-only посилання на інший шлях", () => {
    expect(interceptHref(click, a("/"), cur)).toBe("/");
    expect(interceptHref(click, a("?tab=2"), cur)).toBe("/cards/new?tab=2");
  });
  it("hash зберігається в результаті, кирилиця кодується", () => {
    expect(interceptHref(click, a("/g/x#sec"), cur)).toBe("/g/x#sec");
    expect(interceptHref(click, a("/гурти"), cur)).toBe("/%D0%B3%D1%83%D1%80%D1%82%D0%B8");
  });
});

describe("shouldBlockTraverse: прогалини", () => {
  const ev: NavigateInfo = { navigationType: "traverse", cancelable: true, hashChange: false, downloadRequest: null };
  it("downloadRequest порожній рядок — це download (не null) -> не блокує", () => {
    expect(shouldBlockTraverse({ ...ev, downloadRequest: "" }, true, false)).toBe(false);
  });
  it("traverse + cancelable:false (напр. крос-документний, user-activation) -> не блокує", () => {
    expect(shouldBlockTraverse({ ...ev, cancelable: false }, true, false)).toBe(false);
  });
  it("traverse + hashChange (перехід між якорями історії) -> не блокує", () => {
    expect(shouldBlockTraverse({ ...ev, hashChange: true }, true, false)).toBe(false);
  });
  it("bypass має пріоритет навіть над активним гардом", () => {
    expect(shouldBlockTraverse(ev, true, true)).toBe(false);
  });
  it("невідомий/порожній navigationType і регістр -> не блокує", () => {
    for (const t of ["", "Traverse", "TRAVERSE", "push ", "replace"])
      expect(shouldBlockTraverse({ ...ev, navigationType: t }, true, false)).toBe(false);
  });
  it("повертає саме boolean", () => {
    expect(shouldBlockTraverse(ev, true, false)).toBe(true);
    expect(typeof shouldBlockTraverse({ ...ev, cancelable: false }, true, false)).toBe("boolean");
  });
});
