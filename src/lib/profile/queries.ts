import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types/profile";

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
