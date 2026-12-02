import { describe, expect, it } from "vitest";
import { buildCollectionHref, parseCollectionParams } from "@/lib/collection/params";
import { parseUsernameSegment } from "./params";
import { collectionHrefFor, friendCollectionHref, groupStatsHref, profileHref } from "./links";

const G = "11111111-1111-4111-8111-111111111111";
const NAMES = ["abc", "ann_1", "a_b_c", "0123456789", "_x_", "a".repeat(20)];

describe("links (edge)", () => {
  it("валідні username не дають // і мають стабільний вигляд", () => {
    for (const u of NAMES) {
      for (const href of [
        profileHref(u),
        friendCollectionHref(u),
        groupStatsHref(G, u),
        collectionHrefFor(false, u),
      ]) {
        expect(href).not.toContain("//");
        expect(href.startsWith("/")).toBe(true);
        expect(href).toBe(encodeURI(href)); // нічого, що потребує екранування
      }
    }
  });
  it("round-trip: сегмент шляху з href розбирається назад у username", () => {
    for (const u of NAMES) {
      expect(parseUsernameSegment(profileHref(u).split("/")[2])).toBe(u);
      expect(parseUsernameSegment(friendCollectionHref(u).split("/")[2])).toBe(u);
      expect(new URL(groupStatsHref(G, u), "http://x").searchParams.get("user")).toBe(u);
    }
  });
  it("self vs friend", () => {
    expect(collectionHrefFor(true, "ann")).toBe("/cards");
    expect(collectionHrefFor(true, "")).toBe("/cards"); // group-content передає "" для себе
    expect(groupStatsHref(G, null)).toBe(`/groups/${G}`);
    expect(groupStatsHref(G, "")).toBe(`/groups/${G}`); // порожній username = власна
  });
  it("група + друг + інші фільтри", () => {
    const base = friendCollectionHref("ann");
    const f = parseCollectionParams({});
    expect(buildCollectionHref(base, { ...f, groupId: G })).toBe(`/u/ann/collection?group=${G}`);
    const h = buildCollectionHref(base, { ...f, groupId: G, q: "a b", dup: true, page: 3 });
    expect(h.startsWith("/u/ann/collection?")).toBe(true);
    expect(h).not.toContain("//");
    const sp = new URL(h, "http://x").searchParams;
    expect(sp.get("group")).toBe(G);
    expect(sp.get("q")).toBe("a b");
    expect(sp.get("page")).toBe("3");
    // для себе база /cards
    expect(buildCollectionHref(collectionHrefFor(true, "ann"), { ...f, groupId: G })).toBe(
      `/cards?group=${G}`,
    );
    // без фільтрів -> чиста база (без "?")
    expect(buildCollectionHref(base, f)).toBe("/u/ann/collection");
  });
});
