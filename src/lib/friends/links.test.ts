import { describe, expect, it } from "vitest";
import { buildCollectionHref, parseCollectionParams } from "@/lib/collection/params";
import { collectionHrefFor, friendCollectionHref, groupStatsHref, profileHref } from "./links";

const ID = "11111111-1111-4111-8111-111111111111";

describe("friends links", () => {
  it("groupStatsHref", () => {
    expect(groupStatsHref(ID, null)).toBe(`/groups/${ID}`);
    expect(groupStatsHref(ID, "ann")).toBe(`/groups/${ID}?user=ann`);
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
        groupId: ID,
      }),
    ).toBe(`/u/ann/collection?group=${ID}`);
  });
});
