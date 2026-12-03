import { describe, expect, it } from "vitest";
import { navSection } from "./nav";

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
    for (const p of ["/", "/u/ann", "/u/groups", "/u/ann/collectionx", "/templatesx", "/u/templates", "/groupsx", "/cardsx", "/settings"]) {
      expect(navSection(p)).toBeNull();
    }
  });
});
