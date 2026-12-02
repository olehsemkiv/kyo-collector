import Link from "next/link";
import { requireUser } from "@/lib/auth/dal";
import { Avatar } from "@/components/avatar";

export async function HeaderUser() {
  const { profile } = await requireUser();
  return (
    <div className="flex items-center gap-3 text-sm">
      <Avatar url={profile.avatar_url} name={profile.display_name} />
      <span className="text-zinc-900">{profile.display_name}</span>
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
