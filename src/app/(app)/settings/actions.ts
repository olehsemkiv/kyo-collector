"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { validateProfileInput } from "@/lib/profile/validation";
import { isOwnAvatarUrl } from "@/lib/profile/avatar";
import { parseFavoritesInput } from "@/lib/profile/favorites";

export type ProfileFormState = {
  status: "idle" | "success" | "error";
  message?: string;
  errors?: { username?: string; displayName?: string };
};

export async function updateProfile(
  _prev: ProfileFormState,
  formData: FormData,
): Promise<ProfileFormState> {
  const user = await requireUser();

  const result = validateProfileInput({
    username: String(formData.get("username") ?? ""),
    displayName: String(formData.get("displayName") ?? ""),
  });
  if (!result.ok) return { status: "error", errors: result.errors };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .update({
      username: result.data.username,
      display_name: result.data.displayName,
    })
    .eq("id", user.id)
    .select("id");

  if (error) {
    if (error.code === "23505") {
      return { status: "error", errors: { username: "Цей username вже зайнятий" } };
    }
    return { status: "error", message: "Не вдалося зберегти. Спробуйте ще раз." };
  }
  if (!data?.length) {
    return { status: "error", message: "Не вдалося зберегти. Спробуйте ще раз." };
  }

  revalidatePath("/", "layout");
  return { status: "success", message: "Збережено" };
}

export async function updateAvatarUrl(
  url: string,
): Promise<{ ok: boolean; message?: string }> {
  const user = await requireUser();
  const { url: supabaseUrl } = getSupabaseEnv();
  if (!isOwnAvatarUrl(url, user.id, supabaseUrl)) {
    return { ok: false, message: "Некоректне посилання на аватар" };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .update({ avatar_url: url })
    .eq("id", user.id)
    .select("id");
  if (error || !data?.length) {
    return { ok: false, message: "Не вдалося оновити аватар" };
  }

  revalidatePath("/", "layout");
  return { ok: true };
}

export type FavoritesFormState = {
  status: "idle" | "success" | "error";
  message?: string;
};

export async function updateFavorites(
  _prev: FavoritesFormState,
  formData: FormData,
): Promise<FavoritesFormState> {
  const user = await requireUser();

  const parsed = parseFavoritesInput({
    favoriteMemberId: String(formData.get("favoriteMemberId") ?? ""),
    favoriteAlbumId: String(formData.get("favoriteAlbumId") ?? ""),
  });
  if (!parsed.ok) {
    return {
      status: "error",
      message: parsed.errors.memberId ?? parsed.errors.albumId ?? "Некоректні дані",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .update({
      favorite_member_id: parsed.data.memberId,
      favorite_album_id: parsed.data.albumId,
    })
    .eq("id", user.id)
    .select("id");

  if (error) {
    if (error.code === "23503") {
      return {
        status: "error",
        message: "Учасницю або альбом не знайдено (можливо, їх видалили). Оберіть ще раз",
      };
    }
    return { status: "error", message: "Не вдалося зберегти. Спробуйте ще раз." };
  }
  if (!data?.length) {
    return { status: "error", message: "Не вдалося зберегти. Спробуйте ще раз." };
  }

  revalidatePath("/", "layout");
  return { status: "success", message: "Збережено" };
}
