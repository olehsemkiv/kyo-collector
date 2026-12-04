import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: vi.fn(async () => {}) }));
vi.mock("next/navigation", () => ({ unstable_rethrow: vi.fn() }));

const getCard = vi.fn();
const getGroupBasic = vi.fn();
const getTemplate = vi.fn();
const getProfileByUsername = vi.fn();
vi.mock("@/lib/cards/queries", () => ({ getCard: (...a: unknown[]) => getCard(...a) }));
vi.mock("@/lib/catalog/queries", () => ({ getGroupBasic: (...a: unknown[]) => getGroupBasic(...a) }));
vi.mock("@/lib/templates/queries", () => ({ getTemplate: (...a: unknown[]) => getTemplate(...a) }));
vi.mock("@/lib/profile/queries", () => ({
  getProfileByUsername: (...a: unknown[]) => getProfileByUsername(...a),
}));

import {
  cardMetadata,
  friendGroupMetadata,
  friendMetadata,
  friendTemplateMetadata,
  groupMetadata,
  templateMetadata,
} from "./resolvers";

const ID = "123e4567-e89b-42d3-a456-426614174000";
const p = <T,>(v: T) => ({ params: Promise.resolve(v) });

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("resolvers: невалідні параметри без запиту до БД", () => {
  it("невалідний uuid -> запасний title", async () => {
    expect(await cardMetadata(p({ id: "x" }))).toEqual({ title: "Картка" });
    expect(await groupMetadata(p({ id: "x" }))).toEqual({ title: "Гурт" });
    expect(await groupMetadata(p({ id: "x" }), true)).toEqual({ title: "Статистика" });
    expect(await templateMetadata(p({ id: "x" }))).toEqual({ title: "Темплейт" });
    expect(await templateMetadata(p({ id: "x" }), true)).toEqual({ title: "Редагування темплейту" });
    expect(getCard).not.toHaveBeenCalled();
    expect(getGroupBasic).not.toHaveBeenCalled();
    expect(getTemplate).not.toHaveBeenCalled();
  });

  it("невалідний username -> запасний title, без запиту", async () => {
    expect(await friendMetadata(p({ username: "%E0%A4%A" }), "profile")).toEqual({ title: "Профіль" });
    expect(await friendMetadata(p({ username: "a b!" }), "collection")).toEqual({ title: "Колекція" });
    expect(await friendGroupMetadata(p({ username: "!!", id: ID }))).toEqual({ title: "Гурт" });
    expect(await friendGroupMetadata(p({ username: "bohdan", id: "x" }), true)).toEqual({
      title: "Статистика",
    });
    expect(await friendTemplateMetadata(p({ username: "bohdan", id: "x" }))).toEqual({
      title: "Темплейт",
    });
    expect(getProfileByUsername).not.toHaveBeenCalled();
  });
});

describe("resolvers: дані", () => {
  it("успіх і «Не знайдено»", async () => {
    getCard.mockResolvedValueOnce({ caption: "Cap" });
    expect(await cardMetadata(p({ id: ID }))).toEqual({ title: "Cap" });
    getCard.mockResolvedValueOnce(null);
    expect(await cardMetadata(p({ id: ID }))).toEqual({ title: "Не знайдено" });
    getGroupBasic.mockResolvedValueOnce({ name: "IVE" });
    expect(await groupMetadata(p({ id: ID }), true)).toEqual({ title: "Статистика IVE" });
    getTemplate.mockResolvedValueOnce({ title: "T" });
    expect(await templateMetadata(p({ id: ID }), true)).toEqual({ title: "Редагування: T" });
  });

  it("друг: профіль, гурт, темплейт; будь-який null -> «Не знайдено»", async () => {
    getProfileByUsername.mockResolvedValue({ display_name: "Bohdan" });
    expect(await friendMetadata(p({ username: "Bohdan" }), "groups")).toEqual({ title: "Гурти Bohdan" });
    getGroupBasic.mockResolvedValueOnce({ name: "IVE" });
    expect(await friendGroupMetadata(p({ username: "bohdan", id: ID }))).toEqual({ title: "IVE · Bohdan" });
    getGroupBasic.mockResolvedValueOnce(null);
    expect(await friendGroupMetadata(p({ username: "bohdan", id: ID }))).toEqual({ title: "Не знайдено" });
    getTemplate.mockResolvedValueOnce(null);
    expect(await friendTemplateMetadata(p({ username: "bohdan", id: ID }))).toEqual({ title: "Не знайдено" });
    getProfileByUsername.mockResolvedValueOnce(null);
    expect(await friendMetadata(p({ username: "bohdan" }), "profile")).toEqual({ title: "Не знайдено" });
  });

  it("збій БД -> запасний title", async () => {
    getCard.mockRejectedValueOnce(new Error("db"));
    expect(await cardMetadata(p({ id: ID }))).toEqual({ title: "Картка" });
    getProfileByUsername.mockRejectedValueOnce(new Error("db"));
    expect(await friendMetadata(p({ username: "bohdan" }), "templates")).toEqual({ title: "Темплейти" });
  });
});
