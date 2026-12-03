import { describe, expect, it } from "vitest";
import { navSection } from "./nav";

const ID = "11111111-1111-4111-8111-111111111111";

describe("navSection edge", () => {
  it.each([
    ["/u/x", null],
    ["/u/x/", null],
    ["/u/x/groups", "groups"],
    ["/u/x/groups/", "groups"],
    [`/u/x/groups/${ID}`, "groups"],
    [`/u/x/groups/${ID}/stats`, "groups"],
    [`/groups/${ID}/stats`, "groups"],
    ["/groups/", "groups"],
    ["/u/x/collection", "collection"],
    ["/u/x/collection/", "collection"],
    ["/u/x/collection/extra", "collection"],
    ["/cards/new", "collection"],
    ["/catalog/abc", "catalog"],
    ["/add/catalog", "add"],
    ["", null],
    ["/", "home"],
    ["//", null],
    ["/?x=1", null],
    ["/groupsX", null],
    ["/groups-x", null],
    ["/u/x/groupsX", null],
    ["/u/x/groups2/1", null],
    ["/u//groups", null],
    ["/u/x/y/groups", null],
    ["/x/groups", null],
    ["/u", null],
    ["/u/groups", null],
    ["/Groups", null],
    ["/addx", null],
    ["/catalogue", null],
  ])("%s -> %s", (path, expected) => {
    expect(navSection(path)).toBe(expected);
  });
  it("query/hash у pathname не передбачені, але /groups?x не вважається розділом", () => {
    // pathname з usePathname() не містить query; фіксуємо поточну поведінку
    expect(navSection("/groups?x=1")).toBeNull();
  });
});
