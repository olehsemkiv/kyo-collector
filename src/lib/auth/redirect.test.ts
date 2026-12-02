import { describe, expect, it } from "vitest";
import { safeNextPath } from "./redirect";

describe("safeNextPath", () => {
  it("повертає / для null", () => expect(safeNextPath(null)).toBe("/"));
  it("пропускає відносні шляхи", () => {
    expect(safeNextPath("/settings")).toBe("/settings");
    expect(safeNextPath("/settings?x=1")).toBe("/settings?x=1");
  });
  it("відхиляє небезпечні значення", () => {
    for (const bad of ["//evil.com", "/\\evil.com", "https://evil.com", "javascript:alert(1)", ""]) {
      expect(safeNextPath(bad)).toBe("/");
    }
  });
});

describe("safeNextPath: розширені спроби open-redirect", () => {
  const bad = [
    "///evil.com",
    "/\\\\evil.com",
    "\\\\evil.com",
    "\\/evil.com",
    "/\t/evil.com",
    "/\n/evil.com",
    "/\r/evil.com",
    "/\u0000/evil.com",
    " //evil.com",
    " /settings",
    "http://evil.com",
    "HTTPS://evil.com",
    "data:text/html,x",
    "evil.com",
    "settings",
    "?next=/x",
    "#x",
  ];
  for (const b of bad) {
    it(`відхиляє ${JSON.stringify(b)}`, () => expect(safeNextPath(b)).toBe("/"));
  }
  it("undefined -> /", () => expect(safeNextPath(undefined)).toBe("/"));
  it("закодовані варіанти лишаються відносними (не декодуються)", () => {
    // Значення конкатенується з origin, тому %2F/%5C не стають протокол-відносним URL.
    for (const p of ["/%2F/evil.com", "/%2Fevil.com", "/%5Cevil.com", "/%09/evil.com"]) {
      const out = safeNextPath(p);
      expect(out.startsWith("//")).toBe(false);
      expect(new URL(out, "https://app.test").origin).toBe("https://app.test");
    }
  });
  it("результат завжди лишається на нашому origin", () => {
    for (const p of ["/a", "/a?b=//evil.com", "/a#//evil.com", "/@evil.com", "/.//evil.com"]) {
      expect(new URL(safeNextPath(p), "https://app.test").origin).toBe("https://app.test");
    }
  });
  it("корінь та вкладені шляхи проходять", () => {
    expect(safeNextPath("/")).toBe("/");
    expect(safeNextPath("/a/b?c=d#e")).toBe("/a/b?c=d#e");
  });
});
