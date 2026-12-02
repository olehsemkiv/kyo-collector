import { describe, expect, it } from "vitest";
import {
  CARD_BUCKET,
  CARD_JPEG_FALLBACK_OPTIONS,
  CARD_COMPRESSION_OPTIONS,
  cardObjectPath,
  cardPublicUrl,
  checkInputFile,
  isOwnCardPath,
} from "./storage";

const UID = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const FILE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const MB = 1024 * 1024;

describe("isOwnCardPath: edge", () => {
  it("тільки власна папка", () => {
    expect(isOwnCardPath(`${OTHER}/${FILE}.webp`, UID)).toBe(false);
    expect(isOwnCardPath(`${UID}x/${FILE}.webp`, UID)).toBe(false);
    expect(isOwnCardPath(`${UID}${FILE}.webp`, UID)).toBe(false);
  });
  it.each([
    `${UID}/../${OTHER}/${FILE}.webp`,
    `${UID}/./${FILE}.webp`,
    `${UID}/%2e%2e/${FILE}.webp`,
    `${UID}/${FILE}%2ewebp`,
    `${UID}%2f${FILE}.webp`,
    `${UID}/${FILE}.webp\n`,
    `${UID}/${FILE}.png`,
    `${UID}/${FILE}.jpeg`,
    `${UID}/${FILE}.WEBP`,
    `${UID}/${FILE}`,
    `${UID}/.webp`,
  ])("відхиляє %j", (p) => {
    expect(isOwnCardPath(p, UID)).toBe(false);
  });
  it("userId з regex-метасимволами не розширює збіг", () => {
    expect(isOwnCardPath(`${UID}/${FILE}.webp`, ".*")).toBe(false);
  });
  it(".webp і .jpg приймаються", () => {
    expect(isOwnCardPath(`${UID}/${FILE}.webp`, UID)).toBe(true);
    expect(isOwnCardPath(`${UID}/${FILE}.jpg`, UID)).toBe(true);
  });
});

describe("cardObjectPath: edge", () => {
  it("round-trip з isOwnCardPath", () => {
    for (const m of ["image/webp", "image/jpeg"]) {
      expect(isOwnCardPath(cardObjectPath(UID, FILE, m), UID)).toBe(true);
    }
  });
  it.each(["image/png", "image/gif", "image/heic", "", "IMAGE/WEBP", "image/webp; charset=x"])(
    "кидає для %j",
    (m) => {
      expect(() => cardObjectPath(UID, FILE, m)).toThrow();
    },
  );
});

describe("JPEG fallback: webp не підходить, шлях .jpg", () => {
  it("fallback-опції відрізняються лише fileType", () => {
    expect(CARD_JPEG_FALLBACK_OPTIONS).toEqual({
      ...CARD_COMPRESSION_OPTIONS,
      fileType: "image/jpeg",
    });
    expect(CARD_COMPRESSION_OPTIONS.useWebWorker).toBe(false);
  });
  it("шлях за фактичним типом blob", () => {
    expect(cardObjectPath(UID, FILE, "image/jpeg").endsWith(".jpg")).toBe(true);
    expect(cardObjectPath(UID, FILE, "image/webp").endsWith(".webp")).toBe(true);
  });
});

describe("checkInputFile: edge", () => {
  it("15 МБ + 1 байт → помилка, 0 байт з image/* → null", () => {
    expect(checkInputFile({ type: "image/png", size: 15 * MB + 1 })).toBeTruthy();
    expect(checkInputFile({ type: "image/png", size: 0 })).toBeNull();
  });
  it("порожній type → помилка", () => {
    expect(checkInputFile({ type: "", size: 10 })).toBeTruthy();
  });
});

describe("cardPublicUrl: bucket cards vs avatars", () => {
  const base = "https://abc.supabase.co";
  it("використовує bucket cards, не avatars", () => {
    const url = cardPublicUrl(base, `${UID}/${FILE}.webp`);
    expect(CARD_BUCKET).toBe("cards");
    expect(url).toBe(`${base}/storage/v1/object/public/cards/${UID}/${FILE}.webp`);
    expect(url).not.toContain("/avatars/");
  });
  it("кілька слешів наприкінці base", () => {
    expect(cardPublicUrl(`${base}///`, "a/b.webp")).toBe(
      `${base}/storage/v1/object/public/cards/a/b.webp`,
    );
  });
  it("результат парситься як URL з очікуваним origin і pathname", () => {
    const u = new URL(cardPublicUrl(base, `${UID}/${FILE}.jpg`));
    expect(u.origin).toBe(base);
    expect(u.pathname).toBe(`/storage/v1/object/public/cards/${UID}/${FILE}.jpg`);
  });
});
