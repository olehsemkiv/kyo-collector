import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types/profile";

export type CurrentUser = {
  id: string;
  email: string | null;
  profile: Profile;
};

/** Перевіряє сесію (getClaims) і читає власний профіль. Дедуплікується в межах запиту. */
export const requireUser = cache(async (): Promise<CurrentUser> => {
  // Сесія завжди залежить від запиту; getClaims() читає Date.now(),
  // що Cache Components забороняє до першого динамічного доступу.
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) redirect("/login");

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, username, display_name, avatar_url, created_at")
    .eq("id", claims.sub)
    .maybeSingle<Profile>();

  if (profileError) {
    // Збій БД не повинен розлогінювати: кидаємо, обробить error.tsx.
    console.error("requireUser: profile query failed", profileError);
    throw new Error("Не вдалося завантажити профіль");
  }
  // RLS повернула порожньо: email вилучено зі списку (або профілю немає).
  if (!profile) redirect("/auth/signout?error=not_allowed");

  return {
    id: claims.sub,
    email: typeof claims.email === "string" ? claims.email : null,
    profile,
  };
});
