import { describe, expect, it } from "vitest";
import { parseUserParam, parseUsernameSegment } from "./params";

describe("parseUsernameSegment (edge)", () => {
  it("великі літери й змішаний регістр -> нижній", () => {
    expect(parseUsernameSegment("ANN_1")).toBe("ann_1");
    expect(parseUsernameSegment("%41%4E%4e")).toBe("ann");
  });
  it("%2F, зворотний слеш, крапки, NUL -> null", () => {
    for (const v of ["%2F", "ann%2Fx", "%2Fann", "ann%5Cx", "%2e%2e%2f", "..", ".", "%00ann", "ann%00"]) {
      expect(parseUsernameSegment(v)).toBeNull();
    }
  });
  it("подвійне кодування декодується лише раз -> null", () => {
    expect(parseUsernameSegment("%2541nn")).toBeNull();
  });
  it("кирилиця (сира й закодована) -> null", () => {
    expect(parseUsernameSegment("Аня")).toBeNull();
    expect(parseUsernameSegment("%D0%90%D0%BD%D1%8F")).toBeNull();
    expect(parseUsernameSegment("ann%D1%96")).toBeNull();
  });
  it("довжина: 3 і 20 ок, 2 і 21 ні", () => {
    expect(parseUsernameSegment("abc")).toBe("abc");
    expect(parseUsernameSegment("a".repeat(20))).toBe("a".repeat(20));
    expect(parseUsernameSegment("ab")).toBeNull();
    expect(parseUsernameSegment("a".repeat(21))).toBeNull();
    expect(parseUsernameSegment("a".repeat(5000))).toBeNull();
  });
  it("порожнє / пробіли / ? # -> null", () => {
    for (const v of ["", " ", "%20%20", "ann?x=1", "ann#x", "a nn", "ann%20x"]) {
      expect(parseUsernameSegment(v)).toBeNull();
    }
  });
  it("пробіли навколо обрізаються (у т.ч. закодовані)", () => {
    expect(parseUsernameSegment("%20ann%20")).toBe("ann");
  });
});

describe("parseUserParam (edge)", () => {
  it("порожній масив / [''] / перший порожній -> none", () => {
    expect(parseUserParam({ user: [] })).toEqual({ kind: "none" });
    expect(parseUserParam({ user: [""] })).toEqual({ kind: "none" });
    expect(parseUserParam({ user: ["", "ann"] })).toEqual({ kind: "none" });
  });
  it("береться лише перше значення масиву", () => {
    expect(parseUserParam({ user: ["bad!", "ann"] })).toEqual({ kind: "invalid" });
    expect(parseUserParam({ user: ["ANN", "bo"] })).toEqual({ kind: "user", username: "ann" });
  });
  it("лише пробіли -> invalid (не none)", () => {
    expect(parseUserParam({ user: "   " })).toEqual({ kind: "invalid" });
  });
  it("кирилиця, %, слеш, довге -> invalid", () => {
    for (const v of ["Аня", "%41nn", "a/b", "ann\n x", "x".repeat(1000), "a".repeat(21)]) {
      expect(parseUserParam({ user: v })).toEqual({ kind: "invalid" });
    }
  });
  it("межі довжини", () => {
    expect(parseUserParam({ user: "abc" })).toEqual({ kind: "user", username: "abc" });
    expect(parseUserParam({ user: "a".repeat(20) })).toEqual({ kind: "user", username: "a".repeat(20) });
    expect(parseUserParam({ user: "ab" })).toEqual({ kind: "invalid" });
  });
  it("власні ключі прототипу (constructor/toString) не вважаються user", () => {
    expect(parseUserParam(Object.create({ user: "ann" }))).toEqual({ kind: "none" });
  });
});
