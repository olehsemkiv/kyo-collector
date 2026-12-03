import { describe, expect, it } from "vitest";
import { cardErrorMessage } from "./errors";

const fk = (name: string) => ({
  code: "23503",
  message: `insert or update on table "cards" violates foreign key constraint "${name}"`,
});

describe("cardErrorMessage", () => {
  it("FK за назвою constraint", () => {
    expect(cardErrorMessage("create", fk("cards_member_group_fkey"))).toEqual({
      field: "memberId",
      message: "Учасниця не належить до вибраної групи (або її видалили)",
    });
    expect(cardErrorMessage("update", fk("cards_album_group_fkey"))).toEqual({
      field: "albumId",
      message: "Альбом не належить до вибраної групи (або його видалили)",
    });
    expect(cardErrorMessage("create", fk("cards_group_fkey"))).toEqual({
      field: "groupId",
      message: "Групу не знайдено (можливо, її видалили)",
    });
    expect(cardErrorMessage("create", fk("card_tags_tag_fkey"))).toEqual({
      field: "tagIds",
      message: "Один із тегів видалено. Оновіть сторінку",
    });
  });
  it("23503 без відомої назви", () => {
    expect(cardErrorMessage("create", fk("other_fkey"))).toEqual({
      message: "Не вдалося зберегти. Спробуйте ще раз.",
    });
  });
  it("інші коди", () => {
    expect(cardErrorMessage("create", { code: "42501" }).message).toBe("Немає прав на цю дію");
    expect(cardErrorMessage("create", { code: "23514" }).message).toBe("Некоректні дані");
    expect(cardErrorMessage("create", { code: "23505" }).message).toBe("Некоректні дані");
    expect(cardErrorMessage("update", { code: "22P02" }).message).toBe("Некоректні дані");
  });
  it("невідоме", () => {
    expect(cardErrorMessage("update", {}).message).toBe("Не вдалося зберегти. Спробуйте ще раз.");
    expect(cardErrorMessage("delete", { code: "XX" }).message).toBe(
      "Не вдалося видалити. Спробуйте ще раз.",
    );
  });
});

describe("cardErrorMessage: каталог і колекція (етап C)", () => {
  it("kyo:card_in_use -> текст про інших колекціонерів", () => {
    const r = cardErrorMessage("delete", { code: "23514", message: "kyo:card_in_use" });
    expect(r.field).toBeUndefined();
    expect(r.message).toContain("мають у колекціях інші");
  });
  it("інша 23514 лишається «Некоректні дані»", () => {
    expect(cardErrorMessage("create", { code: "23514", message: "check" }).message).toBe(
      "Некоректні дані",
    );
  });
  it("23505 collection_items_pkey -> вже у вашій колекції", () => {
    const r = cardErrorMessage("add", {
      code: "23505",
      message: 'duplicate key value violates unique constraint "collection_items_pkey"',
    });
    expect(r.message).toBe("Картка вже у вашій колекції");
  });
  it("23503 collection_items_card_fkey -> картку видалено з каталогу", () => {
    const r = cardErrorMessage("add", {
      code: "23503",
      message: 'insert or update on table "collection_items" violates foreign key constraint "collection_items_card_fkey"',
    });
    expect(r.message).toBe("Картку видалено з каталогу");
  });
  it("збій додавання/зміни запису: загальний текст про збереження", () => {
    expect(cardErrorMessage("item", {}).message).toBe("Не вдалося зберегти. Спробуйте ще раз.");
  });
  it("вітрина: ліміт і не-have", () => {
    expect(
      cardErrorMessage("feature", { code: "23514", message: "kyo:featured_limit" }).message,
    ).toBe("У вітрині вже 12 карток. Спершу приберіть одну");
    expect(
      cardErrorMessage("feature", { code: "23514", message: "kyo:featured_not_have" }).message,
    ).toBe("У вітрину можна додати лише картку «В наявності»");
  });
});
