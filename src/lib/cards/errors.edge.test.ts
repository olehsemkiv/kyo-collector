import { describe, expect, it } from "vitest";
import { cardErrorMessage } from "./errors";

const SAVE = "Не вдалося зберегти. Спробуйте ще раз.";
const DEL = "Не вдалося видалити. Спробуйте ще раз.";

describe("cardErrorMessage: edge", () => {
  it("constraint у details, а не в message", () => {
    expect(
      cardErrorMessage("update", {
        code: "23503",
        message: "violates foreign key",
        details: 'Key is not present... constraint "cards_member_group_fkey"',
      }).field,
    ).toBe("memberId");
  });
  it("cards_group_fkey не плутається з cards_member_group_fkey (підрядок)", () => {
    const r = cardErrorMessage("create", {
      code: "23503",
      message: 'violates foreign key constraint "cards_member_group_fkey"',
    });
    expect(r.field).toBe("memberId");
  });
  it("23503 при видаленні відомого FK теж мапиться за назвою", () => {
    expect(
      cardErrorMessage("delete", {
        code: "23503",
        message: 'update or delete on table "tags" violates foreign key constraint "card_tags_tag_fkey" on table "card_tags"',
      }).field,
    ).toBe("tagIds");
  });
  it("назва без лапок не збігається", () => {
    expect(
      cardErrorMessage("create", { code: "23503", message: "cards_group_fkey" }),
    ).toEqual({ message: SAVE });
  });
  it("23503 без message/details", () => {
    expect(cardErrorMessage("create", { code: "23503" })).toEqual({ message: SAVE });
    expect(cardErrorMessage("delete", { code: "23503" })).toEqual({ message: DEL });
  });
  it("23505 (image_path unique) і check-constraint", () => {
    expect(
      cardErrorMessage("create", {
        code: "23505",
        message: 'duplicate key value violates unique constraint "cards_image_path_key"',
      }),
    ).toEqual({ message: "Некоректні дані" });
    expect(
      cardErrorMessage("create", {
        code: "23514",
        message: 'violates check constraint "cards_image_path_check"',
      }),
    ).toEqual({ message: "Некоректні дані" });
    expect(
      cardErrorMessage("update", {
        code: "23514",
        message: 'violates check constraint "cards_quantity_check"',
      }).field,
    ).toBeUndefined();
  });
  it("невідомі коди залежать від op", () => {
    expect(cardErrorMessage("create", { code: "99999" }).message).toBe(SAVE);
    expect(cardErrorMessage("update", { code: "PGRST116" }).message).toBe(SAVE);
    expect(cardErrorMessage("delete", {}).message).toBe(DEL);
  });
  it("42501 однаково для будь-якої операції", () => {
    for (const op of ["create", "update", "delete"] as const) {
      expect(cardErrorMessage(op, { code: "42501" }).message).toBe("Немає прав на цю дію");
    }
  });
});
