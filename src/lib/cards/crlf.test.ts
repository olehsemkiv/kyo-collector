import { describe, expect, it } from "vitest";
import { cardRawFromFormData, validateCardInput, type CardRawInput } from "./validation";

const UID = "11111111-1111-4111-8111-111111111111";
const G = "33333333-3333-4333-8333-333333333333";
const FILE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

function raw(over: Partial<CardRawInput> = {}): CardRawInput {
  return {
    caption: "Title",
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

describe("CRLF → LF", () => {
  it("note: переноси нормалізуються", () => {
    const r = validateCardInput(raw({ note: "a\r\nb\rc" }), UID);
    expect(r.ok && r.data.note).toBe("a\nb\nc");
  });
  it("500 символів з CRLF не перевищують ліміт", () => {
    const note = "a\r\n".repeat(250).trimEnd();
    const r = validateCardInput(raw({ note }), UID);
    expect(r.ok).toBe(true);
  });
  it("cardRawFromFormData нормалізує переноси", () => {
    const fd = new FormData();
    fd.set("note", "x\r\ny");
    expect(cardRawFromFormData(fd).note).toBe("x\ny");
  });
});
