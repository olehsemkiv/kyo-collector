import { describe, expect, it } from "vitest";
import { interceptHref, shouldBlockTraverse, type ClickInfo, type NavigateInfo } from "./leave-guard";

const click: ClickInfo = { button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, defaultPrevented: false };
const cur = { origin: "https://kyo.test", pathname: "/templates/1/edit", search: "?a=1" };
const a = (href: string, extra: Partial<{ target: string; download: boolean }> = {}) => ({
  href,
  target: "",
  download: false,
  ...extra,
});

describe("interceptHref", () => {
  it("внутрішнє посилання -> pathname+search+hash", () => {
    expect(interceptHref(click, a("https://kyo.test/cards?x=1#top"), cur)).toBe("/cards?x=1#top");
  });
  it("відносний href резолвиться відносно поточного URL", () => {
    expect(interceptHref(click, a("../2"), cur)).toBe("/templates/2");
    expect(interceptHref(click, a("/add"), cur)).toBe("/add");
  });
  it("target=_self дозволено", () => {
    expect(interceptHref(click, a("/cards", { target: "_self" }), cur)).toBe("/cards");
  });
  it.each([
    ["ctrl", { ctrlKey: true }],
    ["meta", { metaKey: true }],
    ["shift", { shiftKey: true }],
    ["alt", { altKey: true }],
    ["середня кнопка", { button: 1 }],
    ["defaultPrevented", { defaultPrevented: true }],
  ])("%s -> null", (_n, patch) => {
    expect(interceptHref({ ...click, ...patch }, a("/cards"), cur)).toBeNull();
  });
  it("target=_blank, download, інший origin, відсутній <a> -> null", () => {
    expect(interceptHref(click, a("/cards", { target: "_blank" }), cur)).toBeNull();
    expect(interceptHref(click, a("/cards", { download: true }), cur)).toBeNull();
    expect(interceptHref(click, a("https://other.test/cards"), cur)).toBeNull();
    expect(interceptHref(click, null, cur)).toBeNull();
  });
  it("той самий pathname+search (інший hash) -> null", () => {
    expect(interceptHref(click, a("/templates/1/edit?a=1#main-content"), cur)).toBeNull();
    expect(interceptHref(click, a("#main-content"), cur)).toBeNull();
  });
  it("той самий шлях, інший search -> перехоплює", () => {
    expect(interceptHref(click, a("/templates/1/edit?a=2"), cur)).toBe("/templates/1/edit?a=2");
  });
});

describe("shouldBlockTraverse", () => {
  const ev: NavigateInfo = { navigationType: "traverse", cancelable: true, hashChange: false, downloadRequest: null };
  it("блокує traverse при активному гарді", () => {
    expect(shouldBlockTraverse(ev, true, false)).toBe(true);
  });
  it("не блокує без активного гарда, з bypass, не cancelable, hashChange, download", () => {
    expect(shouldBlockTraverse(ev, false, false)).toBe(false);
    expect(shouldBlockTraverse(ev, true, true)).toBe(false);
    expect(shouldBlockTraverse({ ...ev, cancelable: false }, true, false)).toBe(false);
    expect(shouldBlockTraverse({ ...ev, hashChange: true }, true, false)).toBe(false);
    expect(shouldBlockTraverse({ ...ev, downloadRequest: "f" }, true, false)).toBe(false);
  });
  it("push/replace/reload — ніколи", () => {
    for (const t of ["push", "replace", "reload"]) {
      expect(shouldBlockTraverse({ ...ev, navigationType: t }, true, false)).toBe(false);
    }
  });
});
