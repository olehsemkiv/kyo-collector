import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types/profile";
import {
  EMPTY_FAVORITES,
  type FavoriteAlbum,
  type FavoriteMember,
  type ProfileFavorites,
} from "./favorites";

/** Кидає помилку при збої БД, щоб він не перетворився на 404. */
export const getProfileByUsername = cache(async (username: string): Promise<Profile | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, username, display_name, avatar_url, created_at")
    .eq("username", username)
    .maybeSingle<Profile>();
  if (error) {
    console.error("getProfileByUsername failed", error);
    throw new Error("Не вдалося завантажити профіль");
  }
  return data;
});

type FavoritesRow = {
  favorite_member_id: string | null;
  favorite_album_id: string | null;
  favorite_member: FavoriteMember | null;
  favorite_album: FavoriteAlbum | null;
};

/**
 * Улюблені учасниця й альбом профілю. НЕ кидає: профіль має рендеритися й без них.
 * Підказки `!profiles_favorite_*_fkey` обов'язкові: між profiles і members/albums є кілька зв'язків.
 */
export const getProfileFavoritesResult = cache(
  async (profileId: string): Promise<{ favorites: ProfileFavorites; ok: boolean }> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select(
      "favorite_member_id, favorite_album_id, " +
        "favorite_member:members!profiles_favorite_member_fkey(id, name, photo_path, group:groups(id, name, kind)), " +
        "favorite_album:albums!profiles_favorite_album_fkey(id, title, year, cover_path, group:groups(id, name, kind))",
    )
    .eq("id", profileId)
    .maybeSingle<FavoritesRow>();
  if (error || !data) {
    if (error) {
      console.error("getProfileFavorites failed", error);
      return { favorites: EMPTY_FAVORITES, ok: false };
    }
    return { favorites: EMPTY_FAVORITES, ok: true };
  }
  return {
    ok: true,
    favorites: {
      memberId: data.favorite_member_id,
      albumId: data.favorite_album_id,
      member: data.favorite_member,
      album: data.favorite_album,
    },
  };
});

/** Улюблені без ознаки помилки: профіль рендериться й без них. */
export async function getProfileFavorites(profileId: string): Promise<ProfileFavorites> {
  return (await getProfileFavoritesResult(profileId)).favorites;
}
