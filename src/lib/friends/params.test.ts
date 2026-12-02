import { describe, expect, it } from "vitest";
import { parseUserParam, parseUsernameSegment } from "./params";

describe("parseUsernameSegment", () => {
  it("приймає валідні", () => {
    expect(parseUsernameSegment("ann_1")).toBe("ann_1");
    expect(parseUsernameSegment("Ann")).toBe("ann");
    expect(parseUsernameSegment("%41nn")).toBe("ann");
    expect(parseUsernameSegment(" ann ")).toBe("ann");
  });
  it("битий percent-encoding -> null без винятку", () => {
    expect(() => parseUsernameSegment("%E0%A4%A")).not.toThrow();
    expect(parseUsernameSegment("%E0%A4%A")).toBeNull();
  });
  it("відхиляє невалідні", () => {
    for (const v of ["ann-1", "an", "a", "a".repeat(21), "../x", "%2e%2e", ""]) {
      expect(parseUsernameSegment(v)).toBeNull();
    }
  });
});

describe("parseUserParam", () => {
  it("none", () => {
    expect(parseUserParam({})).toEqual({ kind: "none" });
    expect(parseUserParam({ user: "" })).toEqual({ kind: "none" });
    expect(parseUserParam({ user: undefined })).toEqual({ kind: "none" });
  });
  it("user", () => {
    expect(parseUserParam({ user: "Ann" })).toEqual({ kind: "user", username: "ann" });
    expect(parseUserParam({ user: ["ann", "bo"] })).toEqual({ kind: "user", username: "ann" });
  });
  it("invalid", () => {
    for (const v of ["' or 1=1", "../x", "a".repeat(21), "abc-!"]) {
      expect(parseUserParam({ user: v })).toEqual({ kind: "invalid" });
    }
  });
  it("ігнорує невідомі ключі й __proto__, не кидає", () => {
    const raw = JSON.parse('{"__proto__":"x","foo":"bar"}');
    expect(() => parseUserParam(raw)).not.toThrow();
    expect(parseUserParam(raw)).toEqual({ kind: "none" });
    expect(parseUserParam({ foo: "bar" })).toEqual({ kind: "none" });
  });
});
