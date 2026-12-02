import { describe, expect, it } from "vitest";
import { NOT_FOUND_OR_FORBIDDEN, catalogErrorMessage } from "./errors";

describe("catalogErrorMessage", () => {
  it("23505 для кожної сутності", () => {
    expect(catalogErrorMessage("group", "create", "23505")).toBe("Така група вже існує");
    expect(catalogErrorMessage("member", "update", "23505")).toBe(
      "Така учасниця вже є в цій групі",
    );
    expect(catalogErrorMessage("album", "create", "23505")).toBe(
      "Такий альбом уже є в цій групі",
    );
    expect(catalogErrorMessage("tag", "create", "23505")).toBe("Такий тег уже існує");
  });
  it("23503 при видаленні групи", () => {
    expect(catalogErrorMessage("group", "delete", "23503")).toBe(
      "Не можна видалити групу: у ній є учасниці, альбоми або картки",
    );
  });
  it("23503 при видаленні учасниці/альбому/тегу", () => {
    expect(catalogErrorMessage("member", "delete", "23503")).toBe(
      "Не можна видалити: є картки",
    );
    expect(catalogErrorMessage("album", "delete", "23503")).toBe(
      "Не можна видалити: є картки",
    );
  });
  it("23503 при створенні", () => {
    expect(catalogErrorMessage("member", "create", "23503")).toContain(
      "Групу не знайдено",
    );
  });
  it("23514, 42501", () => {
    expect(catalogErrorMessage("tag", "create", "23514")).toBe("Некоректні дані");
    expect(catalogErrorMessage("tag", "delete", "42501")).toBe("Немає прав на цю дію");
  });
  it("невідомий код", () => {
    expect(catalogErrorMessage("tag", "create", "XX")).toBe(
      "Не вдалося зберегти. Спробуйте ще раз.",
    );
    expect(catalogErrorMessage("tag", "create")).toBe(
      "Не вдалося зберегти. Спробуйте ще раз.",
    );
  });
});

describe("catalogErrorMessage: повна матриця", () => {
  const entities = ["group", "member", "album", "tag"] as const;
  const ops = ["create", "update", "delete"] as const;
  const GENERIC = "Не вдалося зберегти. Спробуйте ще раз.";
  const GENERIC_DELETE = "Не вдалося видалити. Спробуйте ще раз.";
  const DUP = {
    group: "Така група вже існує",
    member: "Така учасниця вже є в цій групі",
    album: "Такий альбом уже є в цій групі",
    tag: "Такий тег уже існує",
  };

  it("NOT_FOUND_OR_FORBIDDEN має очікуваний текст", () => {
    expect(NOT_FOUND_OR_FORBIDDEN).toBe("Немає прав або запис уже видалено");
  });

  for (const e of entities) {
    for (const o of ops) {
      it(`23505: ${e}/${o} → текст дубля`, () => {
        expect(catalogErrorMessage(e, o, "23505")).toBe(DUP[e]);
      });
      it(`23514 і 42501: ${e}/${o}`, () => {
        expect(catalogErrorMessage(e, o, "23514")).toBe("Некоректні дані");
        expect(catalogErrorMessage(e, o, "42501")).toBe("Немає прав на цю дію");
      });
      it(`невідомі коди: ${e}/${o}`, () => {
        for (const c of ["", "XX", "23502", "23000", "PGRST116", "42P01", "23505 ", "23505x", undefined]) {
          expect(catalogErrorMessage(e, o, c)).toBe(o === "delete" ? GENERIC_DELETE : GENERIC);
        }
      });
    }
  }

  it("23503 delete: лише група має окремий текст", () => {
    expect(catalogErrorMessage("group", "delete", "23503")).toBe(
      "Не можна видалити групу: у ній є учасниці, альбоми або картки",
    );
    for (const e of ["member", "album", "tag"] as const) {
      expect(catalogErrorMessage(e, "delete", "23503")).toBe("Не можна видалити: є картки");
    }
  });

  it("23503 create: «Групу не знайдено» для всіх сутностей", () => {
    for (const e of entities) {
      expect(catalogErrorMessage(e, "create", "23503")).toBe(
        "Групу не знайдено (можливо, її видалили)",
      );
    }
  });

  it("23503 update: загальний текст (FK при update не очікується)", () => {
    for (const e of entities) {
      expect(catalogErrorMessage(e, "update", "23503")).toBe(GENERIC);
    }
  });
});

describe("catalogErrorMessage: kyo-повідомлення", () => {
  it("відомі коди", () => {
    expect(catalogErrorMessage("member", "update", "23514", "kyo:solo_member_locked")).toContain(
      "соло-виконавця",
    );
    expect(catalogErrorMessage("group", "update", "23514", "kyo:solo_many_members")).toContain(
      "лише одну учасницю",
    );
    expect(
      catalogErrorMessage("group", "update", "23514", "kyo:solo_foreign_group_cards"),
    ).toContain("вся група");
    expect(catalogErrorMessage("album", "update", "42501", "kyo:image_not_own")).toBe(
      "Немає прав на цю дію",
    );
  });
  it("невідомий kyo: загальний текст", () => {
    expect(catalogErrorMessage("group", "update", "23514", "kyo:wat")).toBe(
      "Не вдалося зберегти. Спробуйте ще раз.",
    );
  });
  it("без message нічого не змінилось", () => {
    expect(catalogErrorMessage("group", "update", "23514")).toBe("Некоректні дані");
  });
});
