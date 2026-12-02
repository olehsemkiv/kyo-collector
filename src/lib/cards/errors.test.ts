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
