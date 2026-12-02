import { describe, expect, it } from "vitest";
import { parseUsernameSegment } from "./params";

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
