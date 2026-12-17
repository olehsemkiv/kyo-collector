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

describe("templateErrorMessage: етап 24 (динамічні)", () => {
  it("saveDynamic: правило посилається на видалене", () => {
    expect(templateErrorMessage("saveDynamic", { code: "23503", message: "kyo:template_rule_bad_ref" })).toMatch(
      /видалене з каталогу/,
    );
  });
  it("saveDynamic: соло з учасницями, більше 1000, не автор, перемикання типу", () => {
    expect(
      templateErrorMessage("saveDynamic", { code: "23514", message: "kyo:template_rule_solo_members" }),
    ).toMatch(/соло/);
    expect(templateErrorMessage("saveDynamic", { code: "23514", message: "kyo:template_too_big" })).toMatch(
      /понад 1000 карток/,
    );
    expect(templateErrorMessage("saveDynamic", { code: "42501", message: "kyo:template_not_found" })).toMatch(
      /Немає прав/,
    );
    expect(templateErrorMessage("saveDynamic", { code: "23514", message: "kyo:template_kind_mismatch" })).toMatch(
      /Тип темплейту змінився/,
    );
  });
  it("saveDynamic: check-обмеження правила й загальна помилка", () => {
    expect(
      templateErrorMessage("saveDynamic", { code: "23514", message: 'violates "templates_rule_albums_check"' }),
    ).toBe("Некоректні дані");
    expect(templateErrorMessage("saveDynamic", { code: "XX" })).toMatch(/Не вдалося зберегти/);
  });
  it("saveDynamic: власний звичайний темплейт -> «Тип темплейту змінився»", () => {
    expect(templateErrorMessage("saveDynamic", { code: "23514", message: "kyo:template_kind_mismatch" })).toMatch(
      /Тип темплейту змінився/,
    );
  });
  it("freeze: забагато для звичайного, тип змінився, не знайдено", () => {
    expect(templateErrorMessage("freeze", { code: "23514", message: "kyo:template_too_big" })).toMatch(
      /50 розділів і 1000 карток/,
    );
    expect(templateErrorMessage("freeze", { code: "23514", message: "kyo:template_dynamic_sections" })).toMatch(
      /Тип темплейту змінився/,
    );
    expect(templateErrorMessage("freeze", { code: "42501", message: "kyo:template_not_found" })).toMatch(
      /Немає прав/,
    );
    expect(templateErrorMessage("freeze", {})).toMatch(/заморозити/);
  });
  it("save (звичайний): динамічний темплейт не перезаписується мовчки", () => {
    expect(templateErrorMessage("save", { code: "23514", message: "kyo:template_kind_mismatch" })).toMatch(
      /Тип темплейту змінився/,
    );
  });
});
