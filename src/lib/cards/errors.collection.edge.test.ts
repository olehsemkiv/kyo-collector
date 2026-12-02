import { describe, expect, it } from "vitest";
import {
  ALREADY_IN_COLLECTION_MESSAGE,
  CARD_GONE_MESSAGE,
  CARD_IN_USE_MESSAGE,
  cardErrorMessage,
  type CardOp,
} from "./errors";

const OPS: CardOp[] = ["create", "update", "delete", "add", "item"];

describe("cardErrorMessage: записи колекції", () => {
  it("kyo:card_in_use (23514) -> повідомлення про інші колекції для всіх операцій", () => {
    for (const op of OPS) {
      const r = cardErrorMessage(op, { code: "23514", message: "kyo:card_in_use" });
      expect(r.message, op).toBe(CARD_IN_USE_MESSAGE);
      expect(r.field).toBeUndefined();
    }
  });
  it("kyo:card_in_use у details або в довшому тексті", () => {
    expect(cardErrorMessage("delete", { code: "23514", message: "x", details: "kyo:card_in_use" }).message).toBe(CARD_IN_USE_MESSAGE);
    expect(cardErrorMessage("delete", { code: "23514", message: "ERROR: kyo:card_in_use\nCONTEXT: PL/pgSQL" }).message).toBe(CARD_IN_USE_MESSAGE);
  });
  it("23514 без маркера (CHECK) -> «Некоректні дані», не «card_in_use»", () => {
    const r = cardErrorMessage("delete", { code: "23514", message: 'violates check constraint "collection_items_quantity_check"' });
    expect(r.message).toBe("Некоректні дані");
  });
  it("kyo:card_in_use з іншим кодом не мапиться на card_in_use", () => {
    expect(cardErrorMessage("delete", { code: "XX000", message: "kyo:card_in_use" }).message).not.toBe(CARD_IN_USE_MESSAGE);
    expect(cardErrorMessage("delete", { message: "kyo:card_in_use" }).message).toBe("Не вдалося видалити. Спробуйте ще раз.");
  });
  it("23505 collection_items_pkey (дубль запису) -> «вже у вашій колекції»", () => {
    for (const op of OPS) {
      const r = cardErrorMessage(op, {
        code: "23505",
        message: 'duplicate key value violates unique constraint "collection_items_pkey"',
        details: "Key (user_id, card_id)=(a, b) already exists.",
      });
      expect(r.message, op).toBe(ALREADY_IN_COLLECTION_MESSAGE);
    }
  });
  it("23505 pkey лише в details", () => {
    expect(cardErrorMessage("add", { code: "23505", message: "dup", details: 'constraint "collection_items_pkey"' }).message).toBe(
      ALREADY_IN_COLLECTION_MESSAGE,
    );
  });
  it("23505 для інших унікальних (cards_image_path_key) і без імені -> «Некоректні дані»", () => {
    expect(cardErrorMessage("create", { code: "23505", message: 'unique constraint "cards_image_path_key"' }).message).toBe("Некоректні дані");
    expect(cardErrorMessage("add", { code: "23505" }).message).toBe("Некоректні дані");
  });
  it("23503 collection_items_card_fkey -> «видалено з каталогу», без field", () => {
    const r = cardErrorMessage("add", {
      code: "23503",
      message: 'insert or update on table "collection_items" violates foreign key constraint "collection_items_card_fkey"',
    });
    expect(r).toEqual({ message: CARD_GONE_MESSAGE });
  });
  it("23503 collection_items_user_fkey -> загальне повідомлення (не плутається з card_fkey)", () => {
    const r = cardErrorMessage("add", { code: "23503", message: 'constraint "collection_items_user_fkey"' });
    expect(r.message).toBe("Не вдалося зберегти. Спробуйте ще раз.");
  });
  it("порожній об'єкт помилки й невідомі коди не падають", () => {
    expect(cardErrorMessage("item", {}).message).toBe("Не вдалося зберегти. Спробуйте ще раз.");
    expect(cardErrorMessage("delete", { code: "99999" }).message).toBe("Не вдалося видалити. Спробуйте ще раз.");
  });
});
