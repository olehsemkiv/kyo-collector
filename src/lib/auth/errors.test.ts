import { describe, expect, it } from "vitest";
import { authErrorMessage, isKnownAuthError } from "./errors";

describe("authErrorMessage", () => {
  it("not_allowed", () => expect(authErrorMessage("not_allowed")).toContain("не має доступу"));
  it("auth_failed", () => expect(authErrorMessage("auth_failed")).toContain("Не вдалося увійти"));
  it("невідомий код -> загальне повідомлення", () => {
    expect(authErrorMessage("zzz")).toContain("помилка");
  });
  it("порожній код -> null", () => {
    expect(authErrorMessage(null)).toBeNull();
    expect(authErrorMessage("")).toBeNull();
  });
  it("isKnownAuthError", () => {
    expect(isKnownAuthError("not_allowed")).toBe(true);
    expect(isKnownAuthError("x")).toBe(false);
  });
});

describe("errors: додатково", () => {
  it("undefined -> null", () => expect(authErrorMessage(undefined)).toBeNull());
  it("регістр і пробіли значення мають: невідомі коди -> загальне", () => {
    expect(authErrorMessage("NOT_ALLOWED")).toBe(authErrorMessage("zzz"));
    expect(authErrorMessage(" not_allowed")).toBe(authErrorMessage("zzz"));
  });
  it("прототипні ключі не вважаються відомими", () => {
    for (const k of ["__proto__", "constructor", "toString"]) {
      expect(isKnownAuthError(k)).toBe(false);
      expect(authErrorMessage(k)).toBe(authErrorMessage("zzz"));
    }
  });
  it("isKnownAuthError: auth_failed, null, undefined, порожній", () => {
    expect(isKnownAuthError("auth_failed")).toBe(true);
    expect(isKnownAuthError(null)).toBe(false);
    expect(isKnownAuthError(undefined)).toBe(false);
    expect(isKnownAuthError("")).toBe(false);
  });
  it("тексти відрізняються між кодами", () => {
    expect(authErrorMessage("not_allowed")).not.toBe(authErrorMessage("auth_failed"));
  });
});
