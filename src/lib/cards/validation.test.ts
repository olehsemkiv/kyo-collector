import { describe, expect, it } from "vitest";
import {
  validateCardInput,
  validateNewCardInput,
  type CardRawInput,
  type NewCardRawInput,
} from "./validation";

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
    isUnit: false,
    memberIds: [],
    albumId: A,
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
      raw({ caption: "  Winter   POB ", memberId: "", albumId: "" }),
      UID,
    );
    expect(r).toEqual({
      ok: true,
      data: {
        caption: "Winter POB",
        groupId: G,
        memberId: null,
        memberIds: [],
        albumId: null,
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


describe("validateNewCardInput (каталог + запис колекції)", () => {
  const base = (over: Partial<NewCardRawInput> = {}): NewCardRawInput => ({
    ...raw(),
    addStatus: "have",
    quantity: "1",
    note: "",
    ...over,
  });
  const run = (over: Partial<NewCardRawInput>) => validateNewCardInput(base(over), UID);

  it("addStatus '' -> без запису колекції; quantity/note не впливають", () => {
    const r = run({ addStatus: "", quantity: "abc", note: "x".repeat(900) });
    expect(r.ok && r.data.item).toBeNull();
  });
  it("have + кількість 3 + нотатка -> запис", () => {
    const r = run({ addStatus: "have", quantity: "3", note: " hi " });
    expect(r.ok && r.data.item).toEqual({ status: "have", quantity: 3, note: "hi" });
  });
  it("shipping працює як have", () => {
    const r = run({ addStatus: "shipping", quantity: "2" });
    expect(r.ok && r.data.item).toEqual({ status: "shipping", quantity: 2, note: null });
  });
  it("wishlist -> кількість 1 (поле ігнорується)", () => {
    const r = run({ addStatus: "wishlist", quantity: "" });
    expect(r.ok && r.data.item).toEqual({ status: "wishlist", quantity: 1, note: null });
  });
  it("некоректний addStatus -> помилка addStatus", () => {
    const r = run({ addStatus: "sold" });
    expect(!r.ok && r.errors.addStatus).toBeTruthy();
  });
  it("помилки кількості/нотатки й каталогу збираються разом", () => {
    const r = run({ addStatus: "have", quantity: "0", note: "a".repeat(501), caption: "" });
    expect(!r.ok && Object.keys(r.errors).sort()).toEqual(["caption", "note", "quantity"]);
  });
  it("поля каталогу валідуються як раніше", () => {
    const r = run({ addStatus: "", imagePath: "" });
    expect(!r.ok && r.errors.image).toBeTruthy();
  });
});
