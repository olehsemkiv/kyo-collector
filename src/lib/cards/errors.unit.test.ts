import { describe, expect, it } from "vitest";
import { cardErrorMessage } from "./errors";

describe("помилки юніт-карток", () => {
  it.each([
    ["kyo:unit_too_few", /щонайменше 2/i],
    ["kyo:unit_too_many", /не більше 20/i],
    ["kyo:unit_with_member", /одну учасницю/i],
    ["kyo:unit_solo", /соло/i],
  ])("23514 %s -> поле memberIds", (token, re) => {
    const r = cardErrorMessage("update", { code: "23514", message: token });
    expect(r.field).toBe("memberIds");
    expect(r.message).toMatch(re);
  });

  it("FK card_members_member_fkey -> memberIds", () => {
    const r = cardErrorMessage("create", {
      code: "23503",
      message: 'violates foreign key constraint "card_members_member_fkey"',
    });
    expect(r.field).toBe("memberIds");
  });

  it("наявні мапінги не змінились", () => {
    expect(cardErrorMessage("create", { code: "23503", message: '"cards_member_group_fkey"' }).field).toBe("memberId");
    expect(cardErrorMessage("delete", { code: "23514", message: "kyo:card_in_use" }).field).toBeUndefined();
    expect(cardErrorMessage("create", { code: "23514", message: "other" }).message).toBe("Некоректні дані");
  });
});
