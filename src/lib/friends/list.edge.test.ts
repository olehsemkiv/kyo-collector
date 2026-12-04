import { describe, expect, it } from "vitest";
import { navSection } from "@/lib/nav";
import { activeFriendUsername, activeUsernameFromPath } from "./list";

const friends = ["ann", "bob_1"];

describe("activeFriendUsername: крайові випадки", () => {
  it("свій username (його немає у списку друзів) -> null", () => {
    for (const p of ["/u/me", "/u/me/collection", "/u/ME/groups/1"]) {
      expect(activeFriendUsername(p, friends)).toBeNull();
    }
  });
  it("регістр шляху і кодування", () => {
    expect(activeFriendUsername("/u/ANN", friends)).toBe("ann");
    expect(activeFriendUsername("/u/%41%6e%6E", friends)).toBe("ann");
    expect(activeFriendUsername("/u/bob_1/stats", friends)).toBe("bob_1");
  });
  it("/u/<x> без суфікса, зі слешем наприкінці", () => {
    expect(activeFriendUsername("/u/ann", friends)).toBe("ann");
    expect(activeFriendUsername("/u/ann/", friends)).toBe("ann");
  });
  it("префікс username не збігається з іншим", () => {
    expect(activeFriendUsername("/u/annabel", friends)).toBeNull();
    expect(activeFriendUsername("/u/an", friends)).toBeNull();
    expect(activeFriendUsername("/u/ann-x", friends)).toBeNull();
  });
  it("закодований слеш і сміття -> null", () => {
    expect(activeFriendUsername("/u/ann%2Fcollection", friends)).toBeNull();
    expect(activeFriendUsername("/u/%zz", friends)).toBeNull();
    expect(activeFriendUsername("/u//ann", friends)).toBeNull();
    expect(activeFriendUsername("/x/u/ann", friends)).toBeNull();
    expect(activeFriendUsername("u/ann", friends)).toBeNull();
  });
  it("порожній список друзів -> завжди null", () => {
    expect(activeFriendUsername("/u/ann", [])).toBeNull();
  });
  it("activeUsernameFromPath: пробіли обрізаються, надто короткий/довгий -> null", () => {
    expect(activeUsernameFromPath("/u/%20ann%20")).toBe("ann");
    expect(activeUsernameFromPath("/u/ab")).toBeNull();
    expect(activeUsernameFromPath("/u/" + "a".repeat(21))).toBeNull();
  });
});

describe("підсвітка: розділ + «Друзі»", () => {
  const both = (p: string) => [navSection(p), activeFriendUsername(p, friends) !== null] as const;
  it("/u/<друг>/collection|groups|templates — і розділ, і «Друзі»", () => {
    expect(both("/u/ann/collection")).toEqual(["collection", true]);
    expect(both("/u/ann/groups")).toEqual(["groups", true]);
    expect(both("/u/ann/groups/7/stats")).toEqual(["groups", true]);
    expect(both("/u/ann/templates/3")).toEqual(["templates", true]);
  });
  it("/u/<друг> — лише «Друзі»", () => {
    expect(both("/u/ann")).toEqual([null, true]);
  });
  it("власні сторінки — розділ без «Друзі»", () => {
    expect(both("/cards")).toEqual(["collection", false]);
    expect(both("/u/me/collection")).toEqual(["collection", false]);
    expect(both("/")).toEqual(["home", false]);
  });
});
