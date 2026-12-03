import { describe, expect, it } from "vitest";
import { isSettingsPath, NAV_ITEMS, navSection } from "./nav";

const ID = "11111111-1111-4111-8111-111111111111";

describe("navSection", () => {
  it("groups", () => {
    for (const p of [
      "/groups",
      `/groups/${ID}`,
      `/groups/${ID}/stats`,
      "/u/ann/groups",
      `/u/ann/groups/${ID}`,
      `/u/ann/groups/${ID}/stats`,
    ]) {
      expect(navSection(p)).toBe("groups");
    }
  });
  it("collection", () => {
    for (const p of ["/cards", `/cards/${ID}`, "/u/ann/collection"]) {
      expect(navSection(p)).toBe("collection");
    }
  });
  it("templates", () => {
    for (const p of [
      "/templates",
      `/templates/${ID}`,
      `/templates/${ID}/edit`,
      "/templates/new",
      "/u/ann/templates",
      `/u/ann/templates/${ID}`,
    ]) {
      expect(navSection(p)).toBe("templates");
    }
    expect(navSection("/catalog/templates")).toBe("catalog");
  });
  it("catalog / add", () => {
    expect(navSection("/catalog")).toBe("catalog");
    expect(navSection("/add")).toBe("add");
    expect(navSection("/add/catalog")).toBe("add");
  });
  it("нічого не підсвічує", () => {
    for (const p of ["/u/ann", "/u/groups", "/u/ann/collectionx", "/templatesx", "/u/templates", "/groupsx", "/cardsx", "/settings"]) {
      expect(navSection(p)).toBeNull();
    }
  });
  it("home — лише точний /", () => {
    expect(navSection("/")).toBe("home");
    expect(navSection("")).toBeNull();
  });
  it("NAV_ITEMS: 6 пунктів, кожен href підсвічує власний розділ", () => {
    expect(NAV_ITEMS).toHaveLength(6);
    expect(new Set(NAV_ITEMS.map((i) => i.section)).size).toBe(6);
    for (const i of NAV_ITEMS) expect(navSection(i.href)).toBe(i.section);
  });
  it("isSettingsPath", () => {
    expect(isSettingsPath("/settings")).toBe(true);
    expect(isSettingsPath("/settings/x")).toBe(true);
    expect(isSettingsPath("/settingsx")).toBe(false);
    expect(isSettingsPath("/")).toBe(false);
  });
});
