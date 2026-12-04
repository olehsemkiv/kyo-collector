import { describe, expect, it } from "vitest";
import {
  cardTitle,
  friendItemTitle,
  friendTitle,
  groupTitle,
  HOME_TITLE,
  PAGE_TITLES,
  ROOT_TITLE,
  templateTitle,
  truncateTitle,
} from "./titles";

describe("titles", () => {
  it("корінь: default і шаблон", () => {
    expect(ROOT_TITLE.default).toBe("KYO - Karton");
    expect(ROOT_TITLE.template).toBe("%s · KYO");
    expect(HOME_TITLE).toEqual({ absolute: "KYO - Karton" });
  });

  it("статичні заголовки", () => {
    expect(PAGE_TITLES.cards).toBe("Моя колекція");
    expect(PAGE_TITLES.addCatalog).toBe("Гурти й альбоми");
  });

  it("білдери", () => {
    expect(cardTitle("Cap")).toBe("Cap");
    expect(cardTitle("  ")).toBe("Картка");
    expect(groupTitle("IVE")).toBe("IVE");
    expect(groupTitle("IVE", true)).toBe("Статистика IVE");
    expect(groupTitle(null)).toBe("Гурт");
    expect(groupTitle("", true)).toBe("Статистика");
    expect(templateTitle("T")).toBe("T");
    expect(templateTitle("T", true)).toBe("Редагування: T");
    expect(templateTitle(null, true)).toBe("Редагування темплейту");
    expect(templateTitle(null)).toBe("Темплейт");
  });

  it("friendTitle і friendItemTitle", () => {
    expect(friendTitle("profile", "Bohdan")).toBe("Bohdan");
    expect(friendTitle("collection", "Bohdan")).toBe("Колекція Bohdan");
    expect(friendTitle("groups", "Bohdan")).toBe("Гурти Bohdan");
    expect(friendTitle("templates", "Bohdan")).toBe("Темплейти Bohdan");
    expect(friendTitle("profile", "")).toBe("Профіль");
    expect(friendTitle("collection", null)).toBe("Колекція");
    expect(friendItemTitle("IVE", "Bohdan", "Гурт")).toBe("IVE · Bohdan");
    expect(friendItemTitle("IVE", "Bohdan", "Гурт", true)).toBe("Статистика IVE · Bohdan");
    expect(friendItemTitle(null, "Bohdan", "Гурт")).toBe("Гурт");
    expect(friendItemTitle(null, "Bohdan", "Гурт", true)).toBe("Статистика");
  });

  it("truncateTitle обрізає довше за 60 з «…»", () => {
    const long = "а".repeat(80);
    const out = truncateTitle(long);
    expect(out).toHaveLength(60);
    expect(out.endsWith("…")).toBe(true);
    expect(truncateTitle("коротко")).toBe("коротко");
    expect(cardTitle(long)).toHaveLength(60);
  });
});
