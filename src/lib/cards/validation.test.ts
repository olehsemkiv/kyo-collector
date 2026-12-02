import { describe, expect, it } from "vitest";
import { validateCardInput, type CardRawInput } from "./validation";

const UID = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const G = "33333333-3333-4333-8333-333333333333";
const M = "44444444-4444-4444-8444-444444444444";
const A = "55555555-5555-4555-8555-555555555555";
const T1 = "66666666-6666-4666-8666-666666666666";
const FILE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

function raw(over: Partial<CardRawInput> = {}): CardRawInput {
  return {
    caption: "Winter POB",
    groupId: G,
    memberId: M,
    albumId: A,
    quantity: "1",
    note: "",
    imagePath: `${UID}/${FILE}.webp`,
    tagIds: [],
    ...over,
  };
}

function errs(over: Partial<CardRawInput>) {
  const r = validateCardInput(raw(over), UID);
  return r.ok ? null : r.errors;
}

describe("validateCardInput", () => {
  it("валідний ввід нормалізується", () => {
    const r = validateCardInput(
      raw({ caption: "  Winter   POB ", memberId: "", albumId: "", note: "  ", quantity: "3" }),
      UID,
    );
    expect(r).toEqual({
      ok: true,
      data: {
        caption: "Winter POB",
        groupId: G,
        memberId: null,
        albumId: null,
        quantity: 3,
        note: null,
        imagePath: `${UID}/${FILE}.webp`,
        tagIds: [],
      },
    });
  });

  it("caption: межі", () => {
    expect(errs({ caption: "" })?.caption).toBeTruthy();
    expect(errs({ caption: "   " })?.caption).toBeTruthy();
    expect(errs({ caption: "a".repeat(101) })?.caption).toBeTruthy();
    expect(errs({ caption: "a".repeat(100) })).toBeNull();
    expect(errs({ caption: "💖".repeat(100) })).toBeNull();
    expect(errs({ caption: "💖".repeat(101) })?.caption).toBeTruthy();
  });

  it("groupId", () => {
    expect(errs({ groupId: "" })?.groupId).toBeTruthy();
    expect(errs({ groupId: "abc" })?.groupId).toBeTruthy();
  });

  it("memberId / albumId", () => {
    expect(errs({ memberId: "abc" })?.memberId).toBeTruthy();
    expect(errs({ albumId: "abc" })?.albumId).toBeTruthy();
    expect(errs({ memberId: "", albumId: "" })).toBeNull();
  });

  it("quantity", () => {
    for (const q of ["0", "100", "1.5", "-1", "", "abc", "007"]) {
      expect(errs({ quantity: q })?.quantity, q).toBeTruthy();
    }
    expect(errs({ quantity: "1" })).toBeNull();
    expect(errs({ quantity: "99" })).toBeNull();
  });

  it("note", () => {
    expect(errs({ note: "a".repeat(500) })).toBeNull();
    expect(errs({ note: "a".repeat(501) })?.note).toBeTruthy();
    const r = validateCardInput(raw({ note: "рядок 1\nрядок 2" }), UID);
    expect(r.ok && r.data.note).toBe("рядок 1\nрядок 2");
  });

  it("tagIds", () => {
    const r = validateCardInput(raw({ tagIds: [T1, T1] }), UID);
    expect(r.ok && r.data.tagIds).toEqual([T1]);
    expect(errs({ tagIds: ["nope"] })?.tagIds).toBeTruthy();
    const many = Array.from(
      { length: 21 },
      (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
    );
    expect(errs({ tagIds: many })?.tagIds).toBeTruthy();
    expect(errs({ tagIds: many.slice(0, 20) })).toBeNull();
  });

  it("imagePath", () => {
    expect(errs({ imagePath: `${OTHER}/${FILE}.webp` })?.image).toBeTruthy();
    expect(errs({ imagePath: `${UID}/${FILE}` })?.image).toBeTruthy();
    expect(errs({ imagePath: `${UID}/${FILE}.png` })?.image).toBeTruthy();
    expect(errs({ imagePath: `${UID}/../${OTHER}/${FILE}.webp` })?.image).toBeTruthy();
    expect(errs({ imagePath: "" })?.image).toBeTruthy();
    expect(errs({ imagePath: `${UID}/${FILE}.jpg` })).toBeNull();
  });
});

