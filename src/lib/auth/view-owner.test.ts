import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
class NotFound extends Error {}
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new NotFound("NEXT_NOT_FOUND");
  },
}));
const ME = { id: "me", username: "me_user", display_name: "Me" };
vi.mock("@/lib/auth/dal", () => ({ requireUser: async () => ({ id: "me", profile: ME }) }));
const getProfileByUsername = vi.fn();
vi.mock("@/lib/profile/queries", () => ({
  getProfileByUsername: (u: string) => getProfileByUsername(u),
}));

import { resolveViewOwner } from "./view-owner";
import { resolveGroupsOwner } from "@/lib/groups/owner";
import { groupsBaseHref } from "@/lib/friends/links";

const base = (u: string | null) => (u ? `/u/${u}/x` : "/x");

beforeEach(() => getProfileByUsername.mockReset());

describe("resolveViewOwner", () => {
  it("me: власний вигляд без запиту профілю", async () => {
    const r = await resolveViewOwner({ kind: "me" }, base);
    expect(r).toEqual({ userId: "me", owner: ME, isOwner: true, basePath: "/x" });
    expect(getProfileByUsername).not.toHaveBeenCalled();
  });

  it("user: друг -> isOwner false, basePath з username", async () => {
    const friend = { id: "f", username: "friend_1" };
    getProfileByUsername.mockResolvedValue(friend);
    const r = await resolveViewOwner({ kind: "user", segment: "friend_1" }, base);
    expect(r).toEqual({ userId: "me", owner: friend, isOwner: false, basePath: "/u/friend_1/x" });
  });

  it("user: свій username -> isOwner true", async () => {
    getProfileByUsername.mockResolvedValue(ME);
    const r = await resolveViewOwner({ kind: "user", segment: "me_user" }, base);
    expect(r.isOwner).toBe(true);
    expect(r.basePath).toBe("/u/me_user/x");
  });

  it("невалідний сегмент -> 404 без запиту до БД", async () => {
    await expect(resolveViewOwner({ kind: "user", segment: "a b/%" }, base)).rejects.toThrow(NotFound);
    await expect(resolveViewOwner({ kind: "user", segment: "%E0%A4%A" }, base)).rejects.toThrow(NotFound);
    expect(getProfileByUsername).not.toHaveBeenCalled();
  });

  it("невідомий username -> 404", async () => {
    getProfileByUsername.mockResolvedValue(null);
    await expect(resolveViewOwner({ kind: "user", segment: "ghost_1" }, base)).rejects.toThrow(NotFound);
  });
});

describe("resolveGroupsOwner (після рефакторингу)", () => {
  it("me: basePath = groupsBaseHref(null)", async () => {
    const r = await resolveGroupsOwner({ kind: "me" });
    expect(r.basePath).toBe(groupsBaseHref(null));
    expect(r.isOwner).toBe(true);
  });

  it("user: basePath = groupsBaseHref(username)", async () => {
    getProfileByUsername.mockResolvedValue({ id: "f", username: "friend_1" });
    const r = await resolveGroupsOwner({ kind: "user", segment: "friend_1" });
    expect(r.basePath).toBe(groupsBaseHref("friend_1"));
    expect(r.isOwner).toBe(false);
  });

  it("невідомий -> 404", async () => {
    getProfileByUsername.mockResolvedValue(null);
    await expect(resolveGroupsOwner({ kind: "user", segment: "ghost_1" })).rejects.toThrow(NotFound);
  });
});
