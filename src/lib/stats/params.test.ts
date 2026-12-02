import { describe, expect, it } from "vitest";
import { parseStatsParams, sanitizeStatsGroup, statsHref } from "./params";

const ID = "3F2504E0-4F89-41D3-9A0C-0305E82C3301";
const id = ID.toLowerCase();

describe("parseStatsParams", () => {
  it("порожні параметри", () => expect(parseStatsParams({})).toEqual({ groupId: null }));
  it("uuid у верхньому регістрі -> lowercase", () =>
    expect(parseStatsParams({ group: ID })).toEqual({ groupId: id }));
  it("сміття -> null", () => {
    for (const g of ["abc", "' or 1=1", ""]) {
      expect(parseStatsParams({ group: g })).toEqual({ groupId: null });
    }
  });
  it("масив -> перший", () => {
    expect(parseStatsParams({ group: [ID, "x"] })).toEqual({ groupId: id });
    expect(parseStatsParams({ group: ["x", ID] })).toEqual({ groupId: null });
  });
  it("невідомі ключі й __proto__ ігноруються", () => {
    const raw = JSON.parse('{"__proto__":"x","foo":"bar"}');
    expect(() => parseStatsParams(raw)).not.toThrow();
    expect(parseStatsParams(raw)).toEqual({ groupId: null });
  });
});

describe("sanitizeStatsGroup", () => {
  it("невідома -> null, відома -> та сама, null -> null", () => {
    expect(sanitizeStatsGroup(id, new Set())).toBeNull();
    expect(sanitizeStatsGroup(id, new Set([id]))).toBe(id);
    expect(sanitizeStatsGroup(null, new Set([id]))).toBeNull();
  });
});

describe("statsHref", () => {
  it("формує посилання", () => {
    expect(statsHref("/u/ann", null)).toBe("/u/ann");
    expect(statsHref("/u/ann", id)).toBe(`/u/ann?group=${id}`);
    expect(statsHref("/", id)).toBe(`/?group=${id}`);
  });
});

describe("parseStatsParams (додаткові)", () => {
  it("group: undefined / порожній масив / не рядок", () => {
    expect(parseStatsParams({ group: undefined })).toEqual({ groupId: null });
    expect(parseStatsParams({ group: [] })).toEqual({ groupId: null });
  });
  it("uuid з пробілами, фігурними дужками, urn або зайвим символом -> null", () => {
    for (const g of [` ${ID}`, `${ID} `, `{${ID}}`, `urn:uuid:${ID}`, `${ID}a`, ID.slice(1), ID.replaceAll("-", "")]) {
      expect(parseStatsParams({ group: g })).toEqual({ groupId: null });
    }
  });
  it("змішаний регістр -> lowercase", () => {
    expect(parseStatsParams({ group: "3f2504E0-4f89-41D3-9a0c-0305E82C3301" })).toEqual({ groupId: id });
  });
  it("інші ключі не впливають", () => {
    expect(parseStatsParams({ sort: "x", group: ID, q: "y" })).toEqual({ groupId: id });
  });
});
