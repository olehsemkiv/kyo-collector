import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

let selectArg = "";
let result: { data: unknown; error: unknown };
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: () => ({
      select: (s: string) => {
        selectArg = s;
        return { eq: () => ({ maybeSingle: async () => result }) };
      },
    }),
  }),
}));
vi.mock("react", async (orig) => ({ ...(await orig<typeof import("react")>()), cache: <T>(f: T) => f }));

import { getProfileFavorites } from "./queries";

beforeEach(() => {
  result = { data: null, error: null };
  selectArg = "";
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("getProfileFavorites", () => {
  it("select містить обидві FK-підказки", async () => {
    await getProfileFavorites("p1");
    expect(selectArg).toContain("members!profiles_favorite_member_fkey");
    expect(selectArg).toContain("albums!profiles_favorite_album_fkey");
  });

  it("мапить рядок", async () => {
    const member = { id: "m", name: "N", photo_path: null, group: { id: "g", name: "G", kind: "group" } };
    result = {
      data: { favorite_member_id: "m", favorite_album_id: null, favorite_member: member, favorite_album: null },
      error: null,
    };
    expect(await getProfileFavorites("p1")).toEqual({
      memberId: "m",
      albumId: null,
      member,
      album: null,
    });
  });

  it("помилка не кидає: порожні улюблені", async () => {
    result = { data: null, error: { code: "PGRST201" } };
    expect(await getProfileFavorites("p1")).toEqual({
      memberId: null,
      albumId: null,
      member: null,
      album: null,
    });
  });
});
