import { describe, expect, it, vi } from "vitest";
import {
  buildFavoriteOptions,
  EMPTY_FAVORITES,
  favoriteAlbumLabel,
  favoriteMemberLabel,
  parseFavoritesInput,
} from "./favorites";

describe("favorites: краї", () => {
  it("EMPTY_FAVORITES порожній", () => {
    expect(EMPTY_FAVORITES).toEqual({ memberId: null, albumId: null, member: null, album: null });
  });

  it("buildFavoriteOptions з порожніми списками", () => {
    expect(buildFavoriteOptions([], [], [])).toEqual({
      memberOptions: [],
      memberSections: [],
      albumOptions: [],
      albumSections: [],
    });
  });

  it("учасниці/альбоми гурту, якого немає в groups (видалений), відкидаються", () => {
    const o = buildFavoriteOptions(
      [],
      [{ id: "m", group_id: "gone", name: "A", photo_path: null }],
      [{ id: "a", group_id: "gone", title: "T", year: null, release_date: null, cover_path: null }],
    );
    expect(o.memberOptions).toEqual([]);
    expect(o.albumOptions).toEqual([]);
  });

  it("не мутує вхідні масиви", () => {
    const groups = [
      { id: "g2", name: "B", kind: "group" as const },
      { id: "g1", name: "A", kind: "group" as const },
    ];
    const snapshot = JSON.stringify(groups);
    buildFavoriteOptions(groups, [], []);
    expect(JSON.stringify(groups)).toBe(snapshot);
  });

  it("альбом без року: description порожній, не 'null'", () => {
    const o = buildFavoriteOptions(
      [{ id: "g", name: "G", kind: "group" }],
      [],
      [{ id: "a", group_id: "g", title: "T", year: null, release_date: null, cover_path: null }],
    );
    expect(o.albumOptions[0].description).toBe("");
  });

  it("однакові імена учасниць у різних гуртах лишаються окремими опціями", () => {
    const o = buildFavoriteOptions(
      [
        { id: "g1", name: "A", kind: "group" },
        { id: "g2", name: "B", kind: "group" },
      ],
      [
        { id: "m1", group_id: "g1", name: "Same", photo_path: null },
        { id: "m2", group_id: "g2", name: "Same", photo_path: null },
      ],
      [],
    );
    expect(o.memberOptions.map((x) => x.section)).toEqual(["g1", "g2"]);
  });

  it("мітки: лише пробіли в назві не ламаються; рік 0 не губиться", () => {
    expect(favoriteMemberLabel({ name: "X", group: { id: "g", name: "G", kind: "group" } })).toBe("X · G");
    expect(favoriteAlbumLabel({ title: "T", year: 0 })).toBe("T · 0");
  });

  it("parseFavoritesInput: валідний + невалідний -> помилка лише на невалідному полі", () => {
    const G = "11111111-1111-4111-8111-111111111111";
    const r = parseFavoritesInput({ favoriteMemberId: G, favoriteAlbumId: "zzz" });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.memberId).toBeUndefined();
      expect(r.errors.albumId).toBeTruthy();
    }
  });

  it("parseFavoritesInput: пробіли навколо uuid обрізаються", () => {
    const G = "11111111-1111-4111-8111-111111111111";
    expect(parseFavoritesInput({ favoriteMemberId: ` ${G} `, favoriteAlbumId: "" })).toEqual({
      ok: true,
      data: { memberId: G, albumId: null },
    });
  });
});

describe("getProfileFavorites: краї", () => {
  it("профіль не знайдено (data null без помилки) -> порожні, без console.error", async () => {
    vi.resetModules();
    vi.doMock("server-only", () => ({}));
    vi.doMock("react", async (orig) => ({ ...(await orig<typeof import("react")>()), cache: <T>(f: T) => f }));
    const eqSpy = vi.fn();
    vi.doMock("@/lib/supabase/server", () => ({
      createClient: async () => ({
        from: () => ({
          select: () => ({
            eq: (...a: unknown[]) => {
              eqSpy(...a);
              return { maybeSingle: async () => ({ data: null, error: null }) };
            },
          }),
        }),
      }),
    }));
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const { getProfileFavorites } = await import("./queries");
    expect(await getProfileFavorites("p9")).toEqual(EMPTY_FAVORITES);
    expect(eqSpy).toHaveBeenCalledWith("id", "p9");
    expect(err).not.toHaveBeenCalled();
  });

  it("помилка логується, але не кидає", async () => {
    vi.resetModules();
    vi.doMock("server-only", () => ({}));
    vi.doMock("react", async (orig) => ({ ...(await orig<typeof import("react")>()), cache: <T>(f: T) => f }));
    vi.doMock("@/lib/supabase/server", () => ({
      createClient: async () => ({
        from: () => ({
          select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: { code: "42703" } }) }) }),
        }),
      }),
    }));
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const { getProfileFavorites } = await import("./queries");
    await expect(getProfileFavorites("p")).resolves.toEqual(EMPTY_FAVORITES);
    expect(err).toHaveBeenCalled();
  });

  it("учасниця є, альбом видалено (null): часткові дані", async () => {
    vi.resetModules();
    vi.doMock("server-only", () => ({}));
    vi.doMock("react", async (orig) => ({ ...(await orig<typeof import("react")>()), cache: <T>(f: T) => f }));
    const member = { id: "m", name: "N", photo_path: null, group: { id: "g", name: "G", kind: "group" } };
    vi.doMock("@/lib/supabase/server", () => ({
      createClient: async () => ({
        from: () => ({
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: { favorite_member_id: "m", favorite_album_id: null, favorite_member: member, favorite_album: null },
                error: null,
              }),
            }),
          }),
        }),
      }),
    }));
    const { getProfileFavorites } = await import("./queries");
    const r = await getProfileFavorites("p");
    expect(r.member).toEqual(member);
    expect(r.album).toBeNull();
    expect(r.albumId).toBeNull();
  });
});
