import { describe, expect, it } from "vitest";
import { activeFriendUsername, activeUsernameFromPath, sortFriends, type FriendRow } from "./list";

const row = (id: string, username: string, display_name: string): FriendRow => ({
  id,
  username,
  display_name,
  avatar_url: null,
  cards: 0,
  copies: 0,
});

describe("sortFriends", () => {
  it("я першим, решта за ім'ям без регістру", () => {
    const rows = [
      row("1", "b", "Bo"),
      row("2", "me", "Яна"),
      row("3", "a", "ann"),
      row("4", "k", "Аня"),
      row("5", "x", "борис"),
    ];
    const out = sortFriends(rows, "2");
    expect(out[0].id).toBe("2");
    expect(out[0].isMe).toBe(true);
    expect(out.slice(1).map((f) => f.display_name)).toEqual(
      ["ann", "Bo", "Аня", "борис"].sort((a, b) =>
        a.localeCompare(b, "uk", { sensitivity: "base" }),
      ),
    );
    expect(out.filter((f) => f.isMe)).toHaveLength(1);
  });
  it("однакові імена за username", () => {
    const out = sortFriends([row("1", "zed", "Ann"), row("2", "abe", "Ann")], "none");
    expect(out.map((f) => f.username)).toEqual(["abe", "zed"]);
    expect(out.some((f) => f.isMe)).toBe(false);
  });
  it("не мутує вхід", () => {
    const rows = [row("1", "b", "Bo"), row("2", "a", "Ann")];
    const copy = JSON.stringify(rows);
    sortFriends(rows, "1");
    expect(JSON.stringify(rows)).toBe(copy);
  });
});

describe("activeUsernameFromPath", () => {
  it("розпізнає", () => {
    expect(activeUsernameFromPath("/u/ann")).toBe("ann");
    expect(activeUsernameFromPath("/u/ann/collection")).toBe("ann");
    expect(activeUsernameFromPath("/u/Ann")).toBe("ann");
  });
  it("інше -> null", () => {
    for (const p of ["/", "/cards", "/u/", "/u", "/users/ann", "/u/a-b"]) {
      expect(activeUsernameFromPath(p)).toBeNull();
    }
  });
});

describe("activeFriendUsername", () => {
  const friends = ["ann", "bob"];
  it("профіль друга та підсторінки", () => {
    expect(activeFriendUsername("/u/ann", friends)).toBe("ann");
    expect(activeFriendUsername("/u/ann/groups/x", friends)).toBe("ann");
  });
  it("не друг (я) або не профіль -> null", () => {
    expect(activeFriendUsername("/u/me", friends)).toBeNull();
    expect(activeFriendUsername("/u/me/collection", friends)).toBeNull();
    expect(activeFriendUsername("/cards", friends)).toBeNull();
  });
  it("нормалізація як у parseUsernameSegment", () => {
    expect(activeFriendUsername("/u/Ann", friends)).toBe("ann");
    expect(activeFriendUsername("/u/%41nn/collection", friends)).toBe("ann");
    expect(activeFriendUsername("/u/%E0%A4%A", friends)).toBeNull();
  });
});
