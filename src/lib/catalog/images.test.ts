import { describe, expect, it } from "vitest";
import {
  CATALOG_COMPRESSION_OPTIONS,
  catalogObjectPath,
  catalogPublicUrl,
  isCatalogPath,
  isOwnCatalogPath,
} from "./images";

const UID = "11111111-1111-4111-8111-111111111111";
const FID = "22222222-2222-4222-8222-222222222222";

describe("catalogObjectPath", () => {
  it("webp і jpeg", () => {
    expect(catalogObjectPath(UID, FID, "image/webp")).toBe(`${UID}/${FID}.webp`);
    expect(catalogObjectPath(UID, FID, "image/jpeg")).toBe(`${UID}/${FID}.jpg`);
  });
  it("кидає на іншому типі", () => {
    expect(() => catalogObjectPath(UID, FID, "image/png")).toThrow();
  });
});

describe("isOwnCatalogPath / isCatalogPath", () => {
  it("свій шлях", () => {
    expect(isOwnCatalogPath(`${UID}/${FID}.webp`, UID)).toBe(true);
    expect(isOwnCatalogPath(`${UID}/${FID}.jpg`, UID)).toBe(true);
  });
  it("чужий, підпапка, розширення, ../, верхній регістр", () => {
    expect(isOwnCatalogPath(`${FID}/${FID}.webp`, UID)).toBe(false);
    expect(isOwnCatalogPath(`${UID}/sub/${FID}.webp`, UID)).toBe(false);
    expect(isOwnCatalogPath(`${UID}/${FID}.png`, UID)).toBe(false);
    expect(isOwnCatalogPath(`${UID}/../${FID}.webp`, UID)).toBe(false);
    expect(isOwnCatalogPath(`${UID}/${"ABCDEF12-1111-4111-8111-111111111111"}.webp`, UID)).toBe(false);
    expect(isOwnCatalogPath(`${UID}/${FID}.webp`, "")).toBe(false);
  });
  it("isCatalogPath перевіряє лише формат", () => {
    expect(isCatalogPath(`${FID}/${UID}.webp`)).toBe(true);
    expect(isCatalogPath("abc.webp")).toBe(false);
  });
});

describe("catalogPublicUrl", () => {
  it("прибирає слеші в кінці base URL", () => {
    expect(catalogPublicUrl("https://x.supabase.co//", "a/b.webp")).toBe(
      "https://x.supabase.co/storage/v1/object/public/catalog/a/b.webp",
    );
  });
});

describe("CATALOG_COMPRESSION_OPTIONS", () => {
  it("фіксовані значення", () => {
    expect(CATALOG_COMPRESSION_OPTIONS.maxWidthOrHeight).toBe(400);
    expect(CATALOG_COMPRESSION_OPTIONS.maxSizeMB).toBeLessThanOrEqual(0.12);
    expect(CATALOG_COMPRESSION_OPTIONS.useWebWorker).toBe(false);
  });
});
