import { describe, expect, it } from "vitest";
import { buildPeopleSwitcher, groupTabHref } from "./switcher";

const row = (id: string, username: string, name: string) => ({ id, username, display_name: name, avatar_url: null, cards: 0, copies: 0 });
const GID = "11111111-1111-4111-8111-111111111111";

describe("buildPeopleSwitcher edge", () => {
  it("порожній список", () => {
    expect(buildPeopleSwitcher({ friends: [], meId: "1", activeId: "1", count: () => 0, href: (b) => b })).toEqual([]);
  });
  it("activeId, якого немає в списку -> ніхто не активний", () => {
    const o = buildPeopleSwitcher({ friends: [row("1", "me", "Я")], meId: "1", activeId: "zzz", count: () => 0, href: (b) => b });
    expect(o.every((x) => !x.active)).toBe(true);
  });
  it("себе -> /groups, друг -> /u/<username>/groups; username кодується", () => {
    const o = buildPeopleSwitcher({
      friends: [row("1", "me", "Я"), row("2", "a b", "Друг")],
      meId: "1", activeId: "1", count: () => 0, href: (b) => b,
    });
    expect(o[0].href).toBe("/groups");
    expect(o[1].href).toBe("/u/a%20b/groups");
  });
  it("«Ви» першим навіть якщо ім'я за алфавітом пізніше; вхід не мутується", () => {
    const friends = [row("2", "a", "Аня"), row("1", "me", "Ярина")];
    const o = buildPeopleSwitcher({ friends, meId: "1", activeId: "1", count: () => 0, href: (b) => b });
    expect(o.map((x) => x.label)).toEqual(["Ви", "Аня"]);
    expect(friends[0].id).toBe("2");
  });
  it("count викликається з id друга", () => {
    const o = buildPeopleSwitcher({ friends: [row("1", "me", "Я"), row("2", "x", "Х")], meId: "1", activeId: "2", count: (id) => Number(id) * 7, href: (b) => b });
    expect(o.map((x) => x.count)).toEqual([7, 14]);
  });
});

describe("groupTabHref edge", () => {
  it("cards без фільтрів, stats — окремий шлях; база себе й друга", () => {
    expect(groupTabHref("cards", GID)("/groups")).toBe(`/groups/${GID}`);
    expect(groupTabHref("stats", GID)("/u/ann/groups")).toBe(`/u/ann/groups/${GID}/stats`);
  });
});
