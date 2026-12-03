import { Suspense } from "react";
import { BrandLink } from "./brand-link";
import { SidebarNav, SidebarSettingsLink } from "./sidebar-nav";
import { SidebarThemeMenu } from "./theme-menu";
import { UserMenu, UserMenuSkeleton } from "./user-menu";
import { SidebarFriends, SidebarFriendsSkeleton } from "@/components/friends/sidebar-friends";

function NavFallback() {
  return <div aria-hidden="true" className="h-[25.5rem]" />;
}

/** Сайдбар (md+): логотип, меню, друзі, налаштування, тема, меню користувача. */
export function Sidebar() {
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-20 flex-col items-center border-r border-line bg-surface md:flex [@media(max-height:480px)]:overflow-y-auto">
      <div className="flex w-full justify-center pt-4 pb-3 [@media(max-height:640px)]:pt-2 [@media(max-height:640px)]:pb-1">
        <BrandLink className="[@media(max-height:640px)]:size-9 [@media(max-height:640px)]:rounded-tile [@media(max-height:640px)]:text-[13px]" />
      </div>
      <div className="w-full shrink-0 px-1">
        <Suspense fallback={<NavFallback />}>
          <SidebarNav />
        </Suspense>
      </div>
      <div className="mt-3 min-h-0 w-full flex-1 overflow-y-auto overscroll-contain border-t border-line px-1 pt-3">
        <Suspense fallback={<SidebarFriendsSkeleton />}>
          <SidebarFriends />
        </Suspense>
      </div>
      <div className="flex w-full shrink-0 flex-col items-center gap-1 border-t border-line py-3 [@media(max-height:640px)]:py-1.5">
        <Suspense fallback={<div aria-hidden="true" className="size-10" />}>
          <SidebarSettingsLink />
        </Suspense>
        <Suspense fallback={<div aria-hidden="true" className="size-10" />}>
          <SidebarThemeMenu />
        </Suspense>
        <Suspense fallback={<UserMenuSkeleton />}>
          <UserMenu placement="sidebar" />
        </Suspense>
      </div>
    </aside>
  );
}
