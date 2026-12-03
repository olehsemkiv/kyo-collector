import { describe, expect, it } from "vitest";
import { templateErrorMessage } from "./errors";

describe("templateErrorMessage", () => {
  it("add", () => {
    expect(
      templateErrorMessage("add", { code: "23503", message: 'violates "template_saves_template_fkey"' }),
    ).toBe("Темплейт видалено");
    expect(templateErrorMessage("add", { code: "42501" })).toBe("Це ваш темплейт");
    expect(templateErrorMessage("add", { code: "XX" })).toMatch(/Не вдалося/);
  });
  it("remove / save / delete — загальні", () => {
    expect(templateErrorMessage("remove", { code: "XX" })).toMatch(/прибрати/);
    expect(templateErrorMessage("save", { message: "kyo:foo" })).toMatch(/зберегти/);
    expect(templateErrorMessage("delete", {})).toMatch(/видалити/);
  });
  it("save: некоректні дані й ліміти", () => {
    expect(templateErrorMessage("save", { code: "22P02" })).toBe("Некоректні дані");
    expect(templateErrorMessage("save", { code: "23502" })).toBe("Некоректні дані");
    expect(templateErrorMessage("save", { code: "23514", message: "kyo:template_bad_payload" })).toBe(
      "Некоректні дані",
    );
    expect(templateErrorMessage("save", { code: "23514", message: "kyo:template_too_big" })).toMatch(
      /Забагато/,
    );
    expect(templateErrorMessage("save", { code: "42501", message: "kyo:template_not_found" })).toMatch(
      /Немає прав/,
    );
  });
});

describe("templateErrorMessage: F2", () => {
  it("save: дубль картки, видалена картка, видалений альбом, check, 42501", () => {
    expect(
      templateErrorMessage("save", { code: "23505", message: 'duplicate key "template_cards_template_card_key"' }),
    ).toBe("Картка вже є в іншому розділі");
    expect(
      templateErrorMessage("save", { code: "23503", message: 'violates "template_cards_card_fkey"' }),
    ).toMatch(/видалено з каталогу/);
    expect(
      templateErrorMessage("save", { code: "23503", details: 'constraint "template_sections_album_fkey"' }),
    ).toBe("Альбом видалено з каталогу");
    expect(templateErrorMessage("save", { code: "23514" })).toBe("Некоректні дані");
    expect(templateErrorMessage("save", { code: "42501" })).toMatch(/Немає прав/);
  });
  it("delete: 42501", () => {
    expect(templateErrorMessage("delete", { code: "42501" })).toMatch(/Немає прав/);
  });
});
