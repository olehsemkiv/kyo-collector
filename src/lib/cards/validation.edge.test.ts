import { describe, expect, it } from "vitest";
import { cardRawFromFormData, validateCardInput, type CardRawInput } from "./validation";

const UID = "11111111-1111-4111-8111-111111111111";
const G = "33333333-3333-4333-8333-333333333333";
const FILE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const T1 = "66666666-6666-4666-8666-666666666666";
const T2 = "77777777-7777-4777-8777-777777777777";

function raw(over: Partial<CardRawInput> = {}): CardRawInput {
  return {
    caption: "Winter POB",
    groupId: G,
    memberId: "",
    albumId: "",
    quantity: "1",
    note: "",
    imagePath: `${UID}/${FILE}.webp`,
    tagIds: [],
    ...over,
  };
}
const run = (over: Partial<CardRawInput>) => validateCardInput(raw(over), UID);
const errs = (over: Partial<CardRawInput>) => {
  const r = run(over);
  return r.ok ? null : r.errors;
};
const uuids = (n: number) =>
  Array.from({ length: n }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`);

describe("validateCardInput: ліміти в code points", () => {
  it("кирилиця: 100 ok, 101 помилка", () => {
    expect(errs({ caption: "ї".repeat(100) })).toBeNull();
    expect(errs({ caption: "ї".repeat(101) })?.caption).toBeTruthy();
  });
  it("емодзі з ZWJ/суррогатами рахуються по code points", () => {
    // 💖 = 1 code point (2 UTF-16 units): 100 штук ok
    expect(errs({ caption: "💖".repeat(100) })).toBeNull();
    // 99 емодзі + 1 літера = 100 ok
    expect(errs({ caption: "💖".repeat(99) + "a" })).toBeNull();
  });
  it("note: 500 кирилиці/емодзі ok, 501 помилка", () => {
    expect(errs({ note: "ї".repeat(500) })).toBeNull();
    expect(errs({ note: "💖".repeat(500) })).toBeNull();
    expect(errs({ note: "💖".repeat(501) })?.note).toBeTruthy();
  });
  it("note: довжина після trim (пробіли по краях не рахуються)", () => {
    expect(errs({ note: ` ${"a".repeat(500)} ` })).toBeNull();
  });
  it("whitespace-only caption", () => {
    for (const c of ["   ", "\t", "\n", " ", " \t\n "]) {
      expect(errs({ caption: c })?.caption, JSON.stringify(c)).toBeTruthy();
    }
  });
  it("caption: внутрішні пробіли схлопуються, значення без trim-розбіжності з CHECK", () => {
    const r = run({ caption: "\t a \n b c " });
    expect(r.ok && r.data.caption).toBe("a b c");
  });
  it("note whitespace-only → null", () => {
    const r = run({ note: " \n\t " });
    expect(r.ok && r.data.note).toBeNull();
  });
});

describe("validateCardInput: quantity", () => {
  it.each(["0", "100", "1.5", "-1", "+1", "", " ", "abc", "1e1", "١", "٣", "1 2", "007", "1,5"])(
    "відхиляє %j",
    (q) => {
      expect(errs({ quantity: q })?.quantity).toBeTruthy();
    },
  );
  it.each([
    ["1", 1],
    ["99", 99],
    [" 3 ", 3],
    ["07", 7],
    ["10", 10],
  ])("приймає %j → %i", (q, n) => {
    const r = run({ quantity: q });
    expect(r.ok && r.data.quantity).toBe(n);
  });
});

describe("validateCardInput: member/album/group", () => {
  it("порожні → null", () => {
    const r = run({ memberId: "", albumId: "" });
    expect(r.ok && r.data.memberId).toBeNull();
    expect(r.ok && r.data.albumId).toBeNull();
  });
  it("пробіл не вважається порожнім → помилка", () => {
    expect(errs({ memberId: " " })?.memberId).toBeTruthy();
    expect(errs({ albumId: " " })?.albumId).toBeTruthy();
  });
  it("валідні uuid зберігаються", () => {
    const r = run({ memberId: T1, albumId: T2 });
    expect(r.ok && [r.data.memberId, r.data.albumId]).toEqual([T1, T2]);
  });
  it("групу не можна лишити порожньою", () => {
    expect(errs({ groupId: "" })?.groupId).toBeTruthy();
    expect(errs({ groupId: ` ${G}` })?.groupId).toBeTruthy();
  });
  it("збирає кілька помилок одразу", () => {
    const e = errs({ caption: "", groupId: "x", quantity: "0", imagePath: "" });
    expect(Object.keys(e ?? {}).sort()).toEqual(["caption", "groupId", "image", "quantity"]);
  });
});

describe("validateCardInput: tagIds", () => {
  it("дублікати схлопуються зі збереженням порядку", () => {
    const r = run({ tagIds: [T2, T1, T2, T1] });
    expect(r.ok && r.data.tagIds).toEqual([T2, T1]);
  });
  it("21 дублікат одного тега → ok (після схлопування 1)", () => {
    expect(errs({ tagIds: Array(21).fill(T1) })).toBeNull();
  });
  it("20 ok, 21 унікальний → помилка", () => {
    expect(errs({ tagIds: uuids(20) })).toBeNull();
    expect(errs({ tagIds: uuids(21) })?.tagIds).toBeTruthy();
  });
  it("не-uuid серед валідних → помилка", () => {
    expect(errs({ tagIds: [T1, "nope"] })?.tagIds).toBeTruthy();
    expect(errs({ tagIds: [""] })?.tagIds).toBeTruthy();
  });
  it("порожній масив ok", () => {
    const r = run({ tagIds: [] });
    expect(r.ok && r.data.tagIds).toEqual([]);
  });
});

describe("validateCardInput: imagePath", () => {
  it("відхиляє traversal, закодовані символи, регістр, пробіли", () => {
    const bad = [
      `${UID}/../${FILE}.webp`,
      `${UID}/%2e%2e/${FILE}.webp`,
      `${UID}/${FILE}%2ewebp`,
      `${UID}/${FILE}.webp `,
      ` ${UID}/${FILE}.webp`,
      `${UID}/${FILE}.webp\n`,
      `${UID}/${FILE.toUpperCase()}.webp`,
      `${UID}/${FILE}.WEBP`,
      `${UID}/${FILE}.webp.png`,
      `/${UID}/${FILE}.webp`,
      `${UID}//${FILE}.webp`,
    ];
    for (const p of bad) expect(errs({ imagePath: p })?.image, p).toBeTruthy();
  });
});

describe("cardRawFromFormData", () => {
  it("кілька tagIds збираються в масив", () => {
    const fd = new FormData();
    fd.set("caption", "c");
    fd.set("groupId", G);
    fd.append("tagIds", T1);
    fd.append("tagIds", T2);
    fd.append("tagIds", T1);
    const r = cardRawFromFormData(fd, "p");
    expect(r.tagIds).toEqual([T1, T2, T1]);
    expect(r.imagePath).toBe("p");
  });
  it("відсутні поля → порожні рядки, tagIds []", () => {
    const r = cardRawFromFormData(new FormData());
    expect(r).toEqual({
      caption: "",
      groupId: "",
      memberId: "",
      albumId: "",
      quantity: "",
      note: "",
      imagePath: "",
      tagIds: [],
    });
  });
  it("imagePath береться з formData, якщо аргумент не заданий", () => {
    const fd = new FormData();
    fd.set("imagePath", "from-form");
    expect(cardRawFromFormData(fd).imagePath).toBe("from-form");
  });
  it("File у полі не ламає (приводиться до рядка)", () => {
    const fd = new FormData();
    fd.set("caption", new File(["x"], "a.txt"));
    expect(typeof cardRawFromFormData(fd).caption).toBe("string");
  });
});
