import { describe, expect, it } from "vitest";
import { buildPeopleSwitcher, groupTabHref } from "./switcher";

const row = (id: string, username: string, name: string) => ({
  id,
  username,
  display_name: name,
  avatar_url: null,
  cards: 0,
  copies: 0,
});

describe("buildPeopleSwitcher", () => {
  const friends = [row("2", "zed", "Зед"), row("1", "me", "Я"), row("3", "ann", "Аня")];
  it("Ви першим, далі за ім'ям; таб зберігається", () => {
    const o = buildPeopleSwitcher({
      friends,
      meId: "1",
      activeId: "3",
      count: (id) => Number(id) * 10,
      href: groupTabHref("stats", "G"),
    });
    expect(o.map((x) => x.label)).toEqual(["Ви", "Аня", "Зед"]);
    expect(o.map((x) => x.href)).toEqual(["/groups/G/stats", "/u/ann/groups/G/stats", "/u/zed/groups/G/stats"]);
    expect(o.map((x) => x.active)).toEqual([false, true, false]);
    expect(o[1].count).toBe(30);
  });
  it("вкладка карток без фільтрів", () => {
    const o = buildPeopleSwitcher({ friends, meId: "1", activeId: "1", count: () => 0, href: groupTabHref("cards", "G") });
    expect(o[1].href).toBe("/u/ann/groups/G");
  });
});

describe("buildPeopleSwitcher: name/avatarUrl", () => {
  it("прокидає display_name і avatar_url", () => {
    const f = { ...row("2", "b", "Bohdan"), avatar_url: "http://a/x.png" };
    const out = buildPeopleSwitcher({ friends: [row("1", "me", "Я"), f], meId: "1", activeId: "2", count: () => 1, href: (b) => b });
    expect(out.find((o) => o.id === "2")).toMatchObject({ name: "Bohdan", avatarUrl: "http://a/x.png" });
  });
});
