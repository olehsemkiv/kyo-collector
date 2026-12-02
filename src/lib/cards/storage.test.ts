import { describe, expect, it } from "vitest";
import {
  cardObjectPath,
  cardPublicUrl,
  checkInputFile,
  isOwnCardPath,
} from "./storage";

const UID = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const FILE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const MB = 1024 * 1024;

describe("checkInputFile", () => {
  it("не зображення", () => {
    expect(checkInputFile({ type: "application/pdf", size: 1000 })).toBeTruthy();
  });
  it("завеликий", () => {
    expect(checkInputFile({ type: "image/jpeg", size: 16 * MB })).toBeTruthy();
  });
  it("heic проходить (декодує компресор)", () => {
    expect(checkInputFile({ type: "image/heic", size: 3 * MB })).toBeNull();
  });
  it("межа 15 МБ", () => {
    expect(checkInputFile({ type: "image/png", size: 15 * MB })).toBeNull();
  });
});

describe("cardObjectPath", () => {
  it("розширення за типом", () => {
    expect(cardObjectPath(UID, FILE, "image/webp")).toBe(`${UID}/${FILE}.webp`);
    expect(cardObjectPath(UID, FILE, "image/jpeg")).toBe(`${UID}/${FILE}.jpg`);
  });
  it("інші типи кидають помилку", () => {
    expect(() => cardObjectPath(UID, FILE, "image/png")).toThrow();
  });
});

describe("isOwnCardPath", () => {
  it("свій шлях", () => {
    expect(isOwnCardPath(`${UID}/${FILE}.webp`, UID)).toBe(true);
    expect(isOwnCardPath(`${UID}/${FILE}.jpg`, UID)).toBe(true);
  });
  it("некоректні", () => {
    expect(isOwnCardPath(`${OTHER}/${FILE}.webp`, UID)).toBe(false);
    expect(isOwnCardPath(`${UID}/sub/${FILE}.webp`, UID)).toBe(false);
    expect(isOwnCardPath(`${UID}/notuuid.webp`, UID)).toBe(false);
    expect(isOwnCardPath(`${UID}/${FILE}.png`, UID)).toBe(false);
    expect(isOwnCardPath("", UID)).toBe(false);
    expect(isOwnCardPath(`${UID}/${FILE}.webp`, "")).toBe(false);
  });
});

describe("cardPublicUrl", () => {
  it("без подвійних слешів", () => {
    const want = `https://x.supabase.co/storage/v1/object/public/cards/${UID}/${FILE}.webp`;
    expect(cardPublicUrl("https://x.supabase.co", `${UID}/${FILE}.webp`)).toBe(want);
    expect(cardPublicUrl("https://x.supabase.co/", `${UID}/${FILE}.webp`)).toBe(want);
  });
});
