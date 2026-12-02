import Link from "next/link";
import { getCurrentUserSafe } from "@/lib/auth/dal";
import { Avatar } from "@/components/avatar";

export async function HeaderUser() {
  // Не кидає: помилка тут поклала б усі сторінки (layout поза (app)/error.tsx).
  const current = await getCurrentUserSafe();
  const profile = current?.profile;
  return (
    <div className="flex items-center gap-3 text-sm">
      {profile && (
        <Link
          href={`/u/${profile.username}`}
          aria-label="Мій профіль"
          className="flex items-center gap-3 text-zinc-900"
        >
          <Avatar url={profile.avatar_url} name={profile.display_name} alt="" />
          <span>{profile.display_name}</span>
        </Link>
      )}
      <Link href="/settings" className="text-zinc-600 hover:text-zinc-900">
        Налаштування
      </Link>
      <form action="/auth/signout" method="POST">
        <button type="submit" className="text-zinc-600 hover:text-zinc-900">
          Вийти
        </button>
      </form>
    </div>
  );
}
