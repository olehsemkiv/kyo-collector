import Link from "next/link";
import { CircleUser, LogOut, Settings, UserRound } from "lucide-react";
import { getCurrentUserSafe } from "@/lib/auth/dal";
import { Avatar } from "@/components/avatar";
import { MenuDisclosure, menuItemClasses } from "@/components/ui/menu-disclosure";
import { ThemeSwitcher } from "@/components/ui/theme-switcher";
import { Skeleton } from "@/components/ui/skeleton";

export function UserMenuSkeleton() {
  return <Skeleton className="size-9 rounded-full" />;
}

/**
 * Меню користувача: аватар → «Мій профіль / (Налаштування) / Вийти».
 * Не кидає: помилка в layout не перехоплюється (app)/error.tsx (див. getCurrentUserSafe).
 */
export async function UserMenu({ placement }: { placement: "sidebar" | "header" }) {
  const current = await getCurrentUserSafe();
  const profile = current?.profile ?? null;
  // Без профілю (збій БД) лишаємо мінімальне меню, щоб користувач міг вийти.
  return (
    <MenuDisclosure
      label={profile ? `Моє меню: ${profile.display_name}` : "Моє меню"}
      summaryClassName="size-10 rounded-full hover:bg-surface-2"
      panelClassName={
        placement === "sidebar" ? "bottom-0 left-full ml-3 w-56" : "right-0 top-full mt-2 w-56"
      }
      summary={
        profile ? (
          <Avatar url={profile.avatar_url} name={profile.display_name} size={32} alt="" />
        ) : (
          <CircleUser size={24} strokeWidth={1.75} aria-hidden="true" className="text-muted" />
        )
      }
    >
      {profile && (
        <>
          <p className="truncate px-3 py-2 text-[13px] font-semibold text-fg">{profile.display_name}</p>
          <Link href={`/u/${profile.username}`} className={menuItemClasses}>
            <UserRound size={16} strokeWidth={1.75} aria-hidden="true" />
            Мій профіль
          </Link>
        </>
      )}
      {(placement === "header" || !profile) && (
        <Link href="/settings" className={menuItemClasses}>
          <Settings size={16} strokeWidth={1.75} aria-hidden="true" />
          Налаштування
        </Link>
      )}
      {placement === "header" && (
        <div className="my-1 border-t border-line pt-1">
          <p className="px-3 py-1.5 text-xs font-medium text-muted">Тема</p>
          <ThemeSwitcher variant="list" />
        </div>
      )}
      <form action="/auth/signout" method="POST">
        <button type="submit" className={menuItemClasses}>
          <LogOut size={16} strokeWidth={1.75} aria-hidden="true" />
          Вийти
        </button>
      </form>
    </MenuDisclosure>
  );
}
