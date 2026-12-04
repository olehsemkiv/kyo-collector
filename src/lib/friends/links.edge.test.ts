import { describe, expect, it } from "vitest";
import { buildCollectionHref, parseCollectionParams } from "@/lib/collection/params";
import { parseUsernameSegment } from "./params";
import {
  collectionHrefFor,
  friendCollectionHref,
  groupHref,
  groupStatsHref,
  groupsBaseHref,
  profileHref,
} from "./links";

const G = "11111111-1111-4111-8111-111111111111";
const NAMES = ["abc", "ann_1", "a_b_c", "0123456789", "_x_", "a".repeat(20)];

describe("links (edge)", () => {
  it("валідні username не дають // і мають стабільний вигляд", () => {
    for (const u of NAMES) {
      for (const href of [
        profileHref(u),
        friendCollectionHref(u),
        groupStatsHref(groupsBaseHref(u), G),
        groupHref(groupsBaseHref(u), G, { memberId: G, albumId: "none" }),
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
      expect(parseUsernameSegment(groupsBaseHref(u).split("/")[2])).toBe(u);
      expect(groupStatsHref(groupsBaseHref(u), G)).toBe(`/u/${u}/groups/${G}/stats`);
    }
  });
  it("self vs friend", () => {
    expect(collectionHrefFor(true, "ann")).toBe("/cards");
    expect(collectionHrefFor(true, "")).toBe("/cards"); // group-content передає "" для себе
    expect(groupsBaseHref(null)).toBe("/groups");
    expect(groupsBaseHref("")).toBe("/groups"); // порожній username = власні гурти
  });
  it("username з небезпечними символами екранується в шляху гуртів", () => {
    expect(groupsBaseHref("a/b?c")).toBe("/u/a%2Fb%3Fc/groups");
  });
  it("група + друг + інші фільтри", () => {
    const base = friendCollectionHref("ann");
    const f = parseCollectionParams({});
    expect(buildCollectionHref(base, { ...f, groupIds: [G] })).toBe(`/u/ann/collection?group=${G}`);
    const h = buildCollectionHref(base, { ...f, groupIds: [G], q: "a b", dup: true, page: 3 });
    expect(h.startsWith("/u/ann/collection?")).toBe(true);
    expect(h).not.toContain("//");
    const sp = new URL(h, "http://x").searchParams;
    expect(sp.get("group")).toBe(G);
    expect(sp.get("q")).toBe("a b");
    expect(sp.get("page")).toBe("3");
    // для себе база /cards
    expect(buildCollectionHref(collectionHrefFor(true, "ann"), { ...f, groupIds: [G] })).toBe(
      `/cards?group=${G}`,
    );
    // без фільтрів -> чиста база (без "?")
    expect(buildCollectionHref(base, f)).toBe("/u/ann/collection");
  });
});


describe("groups links (stage D) extra edge", () => {
  const ID = "11111111-1111-4111-8111-111111111111";
  const M = "22222222-2222-4222-8222-222222222222";
  it("groupsBaseHref: null і порожній рядок -> /groups; username кодується", () => {
    expect(groupsBaseHref(null)).toBe("/groups");
    expect(groupsBaseHref("")).toBe("/groups");
    expect(groupsBaseHref("ann")).toBe("/u/ann/groups");
    expect(groupsBaseHref("a/b?c#d")).toBe("/u/a%2Fb%3Fc%23d/groups");
  });
  it("groupHref: порожні/null фільтри не пишуться; порядок member, album", () => {
    expect(groupHref("/groups", ID)).toBe(`/groups/${ID}`);
    expect(groupHref("/groups", ID, { memberId: null, albumId: null })).toBe(`/groups/${ID}`);
    expect(groupHref("/groups", ID, { memberId: "", albumId: "" })).toBe(`/groups/${ID}`);
    expect(groupHref("/groups", ID, { albumId: "none", memberId: M })).toBe(`/groups/${ID}?member=${M}&album=none`);
    expect(groupHref("/u/ann/groups", ID, { albumId: "none" })).toBe(`/u/ann/groups/${ID}?album=none`);
  });
  it("groupHref: спецсимволи в значенні кодуються", () => {
    expect(groupHref("/groups", ID, { albumId: "a&b=c" })).toBe(`/groups/${ID}?album=a%26b%3Dc`);
  });
  it("groupStatsHref: без query, обидві бази", () => {
    expect(groupStatsHref("/groups", ID)).toBe(`/groups/${ID}/stats`);
    expect(groupStatsHref("/u/ann/groups", ID)).toBe(`/u/ann/groups/${ID}/stats`);
  });
});
