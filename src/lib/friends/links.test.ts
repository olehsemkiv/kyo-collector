import { describe, expect, it } from "vitest";
import { buildCollectionHref, parseCollectionParams } from "@/lib/collection/params";
import {
  cardHref,
  collectionHrefFor,
  friendCollectionHref,
  groupHref,
  groupStatsHref,
  groupsBaseHref,
  profileHref,
} from "./links";

const ID = "11111111-1111-4111-8111-111111111111";
const M = "22222222-2222-4222-8222-222222222222";

describe("friends links", () => {
  it("groupsBaseHref", () => {
    expect(groupsBaseHref(null)).toBe("/groups");
    expect(groupsBaseHref("ann")).toBe("/u/ann/groups");
  });
  it("groupHref", () => {
    expect(groupHref("/groups", ID)).toBe(`/groups/${ID}`);
    expect(groupHref("/u/ann/groups", ID, { memberId: M, albumId: "none" })).toBe(
      `/u/ann/groups/${ID}?member=${M}&album=none`,
    );
    expect(groupHref("/groups", ID, { albumId: M })).toBe(`/groups/${ID}?album=${M}`);
    expect(groupHref("/groups", ID, { memberId: null, albumId: null })).toBe(`/groups/${ID}`);
  });
  it("groupStatsHref", () => {
    expect(groupStatsHref("/groups", ID)).toBe(`/groups/${ID}/stats`);
    expect(groupStatsHref("/u/ann/groups", ID)).toBe(`/u/ann/groups/${ID}/stats`);
  });
  it("profile / collection", () => {
    expect(friendCollectionHref("ann")).toBe("/u/ann/collection");
    expect(profileHref("ann")).toBe("/u/ann");
  });
  it("collectionHrefFor", () => {
    expect(collectionHrefFor(true, "ann")).toBe("/cards");
    expect(collectionHrefFor(false, "ann")).toBe("/u/ann/collection");
  });
  it("комбінація з buildCollectionHref", () => {
    expect(
      buildCollectionHref(friendCollectionHref("ann"), {
        ...parseCollectionParams({}),
        groupIds: [ID],
      }),
    ).toBe(`/u/ann/collection?group=${ID}`);
  });
});

describe("cardHref", () => {
  it("без користувача — /cards/<id>", () => {
    expect(cardHref(ID)).toBe(`/cards/${ID}`);
    expect(cardHref(ID, null)).toBe(`/cards/${ID}`);
    expect(cardHref(ID, "")).toBe(`/cards/${ID}`);
  });
  it("з користувачем додає ?from= з екрануванням", () => {
    expect(cardHref(ID, "ann")).toBe(`/cards/${ID}?from=ann`);
    expect(cardHref(ID, "a b")).toBe(`/cards/${ID}?from=a%20b`);
  });
});
