import { describe, expect, it } from "vitest";
import { activeUsernameFromPath, sortFriends, type FriendRow } from "./list";

const row = (id: string, username: string, display_name: string): FriendRow => ({
  id, username, display_name, avatar_url: null, cards: 0, copies: 0,
});
const names = (rows: FriendRow[], me = "none") => sortFriends(rows, me).map((f) => f.display_name);

describe("sortFriends (edge)", () => {
  it("я першим, навіть коли алфавітно останній", () => {
    const out = sortFriends([row("1", "a", "Аня"), row("2", "z", "Яна"), row("3", "m", "Марта")], "2");
    expect(out.map((f) => f.id)).toEqual(["2", "1", "3"]);
  });
  it("я першим, коли ім'я порожнє / латиниця", () => {
    expect(sortFriends([row("1", "a", "Аня"), row("2", "zz", "Zed")], "2")[0].id).toBe("2");
  });
  it("uk: Ґ після Г, Є після Е, Ї після І, Й після Ї", () => {
    expect(names([row("1", "a", "Ґанна"), row("2", "b", "Ганна"), row("3", "c", "Дана")])).toEqual(["Ганна", "Ґанна", "Дана"]);
    expect(names([row("1", "a", "Єва"), row("2", "b", "Ева"), row("3", "c", "Женя")])).toEqual(["Ева", "Єва", "Женя"]);
    expect(names([row("1", "a", "Їва"), row("2", "b", "Іра"), row("3", "c", "Йосип")])).toEqual(["Іра", "Їва", "Йосип"]);
  });
  it("повний порядок українського алфавіту (перша літера)", () => {
    const alphabet = [..."АБВГҐДЕЄЖЗИІЇЙКЛМНОПРСТУФХЦЧШЩЬЮЯ"];
    const shuffled = [...alphabet].reverse().map((l, i) => row(String(i), `u${i}`, `${l}х`));
    expect(names(shuffled).map((n) => n[0])).toEqual(alphabet);
  });
  it("кирилиця й латиниця: фіксований порядок за uk-колацією (кирилиця перед латиницею), регістр ігнорується", () => {
    const out = names([row("1", "a", "bo"), row("2", "b", "Аня"), row("3", "c", "Ann"), row("4", "d", "борис")]);
    expect(out).toEqual(["Аня", "борис", "Ann", "bo"]);
  });
  it("регістр не впливає на порядок, далі username", () => {
    const out = sortFriends([row("1", "zed", "ann"), row("2", "abe", "ANN")], "x");
    expect(out.map((f) => f.username)).toEqual(["abe", "zed"]);
  });
  it("рівні ім'я й username: порядок вхідного масиву зберігається (стабільне сортування)", () => {
    const out = sortFriends([row("1", "same", "Ann"), row("2", "same", "Ann"), row("3", "same", "Ann")], "x");
    expect(out.map((f) => f.id)).toEqual(["1", "2", "3"]);
  });
  it("порожнє display_name не кидає й іде першим серед інших", () => {
    expect(() => sortFriends([row("1", "a", ""), row("2", "b", "Ann")], "x")).not.toThrow();
    expect(names([row("2", "b", "Ann"), row("1", "a", "")])).toEqual(["", "Ann"]);
  });
  it("порожній вхід; meId не в списку; isMe рівно в одного", () => {
    expect(sortFriends([], "1")).toEqual([]);
    expect(sortFriends([row("1", "a", "A")], "zzz").every((f) => !f.isMe)).toBe(true);
    const out = sortFriends([row("1", "a", "A"), row("2", "b", "B")], "2");
    expect(out.filter((f) => f.isMe)).toHaveLength(1);
  });
  it("не мутує елементи вхідного масиву (немає isMe на оригіналах)", () => {
    const rows = [row("1", "a", "A")];
    sortFriends(rows, "1");
    expect("isMe" in rows[0]).toBe(false);
  });
});

describe("activeUsernameFromPath (edge)", () => {
  it("розпізнає", () => {
    expect(activeUsernameFromPath("/u/ann/")).toBe("ann");
    expect(activeUsernameFromPath("/u/ann/collection/")).toBe("ann");
    expect(activeUsernameFromPath("/u/ANN_1/collection")).toBe("ann_1");
    expect(activeUsernameFromPath("/u/%41nn")).toBe("ann");
    expect(activeUsernameFromPath("/u/ann/anything/else")).toBe("ann");
  });
  it("/groups/..?user=x (pathname без query) -> null; ?user не розбирається", () => {
    expect(activeUsernameFromPath("/groups/11111111-1111-4111-8111-111111111111")).toBeNull();
    expect(activeUsernameFromPath("/groups/x?user=ann")).toBeNull();
  });
  it("не збігається", () => {
    for (const p of [
      "", "/u//collection", "//u/ann", "u/ann", "/x/u/ann", "/U/ann", "/user/ann", "/users/ann",
      "/u/%2F", "/u/%E0%A4%A", "/u/a-b", "/u/ab", "/u/" + "a".repeat(21), "/u/%D0%90%D0%BD%D1%8F", "/cards/u/ann",
    ]) {
      expect(activeUsernameFromPath(p)).toBeNull();
    }
  });
  it("/uann та /u-ann не збігаються", () => {
    expect(activeUsernameFromPath("/uann")).toBeNull();
    expect(activeUsernameFromPath("/u.ann")).toBeNull();
  });
});
