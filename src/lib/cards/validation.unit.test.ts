import { describe, expect, it } from "vitest";
import { cardRawFromFormData, validateCardInput, UNIT_MAX, UNIT_MIN, type CardRawInput } from "./validation";

const UID = "11111111-1111-4111-8111-111111111111";
const G = "33333333-3333-4333-8333-333333333333";
const FILE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

function raw(over: Partial<CardRawInput> = {}): CardRawInput {
  return {
    caption: "Unit",
    groupId: G,
    memberId: "",
    isUnit: true,
    memberIds: [id(1), id(2)],
    albumId: "",
    imagePath: `${UID}/${FILE}.webp`,
    tagIds: [],
    ...over,
  };
}
const run = (over: Partial<CardRawInput>) => validateCardInput(raw(over), UID);
const memberIdsError = (over: Partial<CardRawInput>) => {
  const r = run(over);
  return r.ok ? null : (r.errors.memberIds ?? null);
};

describe("юніт-картка: validateCardInput", () => {
  it("межі", () => {
    expect(UNIT_MIN).toBe(2);
    expect(UNIT_MAX).toBe(20);
    expect(memberIdsError({ memberIds: [] })).toMatch(/щонайменше 2/i);
    expect(memberIdsError({ memberIds: [id(1)] })).toMatch(/щонайменше 2/i);
    expect(memberIdsError({ memberIds: [id(1), id(2)] })).toBeNull();
    expect(memberIdsError({ memberIds: Array.from({ length: 20 }, (_, i) => id(i + 1)) })).toBeNull();
    expect(memberIdsError({ memberIds: Array.from({ length: 21 }, (_, i) => id(i + 1)) })).toMatch(/не більше 20/i);
  });

  it("дублікати зводяться: два однакові id = одна учасниця = помилка", () => {
    expect(memberIdsError({ memberIds: [id(1), id(1)] })).toMatch(/щонайменше 2/i);
    const ok = run({ memberIds: [id(1), id(2), id(1)] });
    expect(ok.ok && ok.data.memberIds).toEqual([id(1), id(2)]);
  });

  it("не-uuid -> помилка поля memberIds", () => {
    expect(memberIdsError({ memberIds: [id(1), "x"] })).toMatch(/некоректна/i);
  });

  it("юніт обнуляє memberId (навіть якщо його надіслано)", () => {
    const r = run({ memberId: id(9) });
    expect(r.ok && r.data.memberId).toBeNull();
  });

  it("без галочки memberIds ігнорується, діє одиночна учасниця", () => {
    const r = run({ isUnit: false, memberId: id(9), memberIds: [id(1)] });
    expect(r.ok && r.data.memberId).toBe(id(9));
    expect(r.ok && r.data.memberIds).toEqual([]);
  });

  it("без галочки некоректна одиночна учасниця — помилка memberId, а не memberIds", () => {
    const r = run({ isUnit: false, memberId: "x", memberIds: [] });
    expect(!r.ok && r.errors.memberId).toBeTruthy();
    expect(!r.ok && r.errors.memberIds).toBeUndefined();
  });
});

describe("юніт-картка: cardRawFromFormData", () => {
  it("читає isUnit=1 і повторювані memberIds", () => {
    const fd = new FormData();
    fd.set("isUnit", "1");
    fd.append("memberIds", id(1));
    fd.append("memberIds", id(2));
    const r = cardRawFromFormData(fd);
    expect(r.isUnit).toBe(true);
    expect(r.memberIds).toEqual([id(1), id(2)]);
  });
  it("інше значення isUnit — не юніт", () => {
    const fd = new FormData();
    fd.set("isUnit", "on");
    expect(cardRawFromFormData(fd).isUnit).toBe(false);
  });
});
