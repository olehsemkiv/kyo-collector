import { Suspense } from "react";
import { BrandLink } from "./brand-link";
import { UserMenu, UserMenuSkeleton } from "./user-menu";
import { MobileFriends, MobileFriendsSkeleton } from "@/components/friends/mobile-friends";

/** Міні-шапка (< md): логотип, «Друзі», моє меню. */
export function MobileHeader() {
  return (
    <header className="sticky top-0 z-30 flex h-[calc(3.5rem+env(safe-area-inset-top))] items-center justify-between gap-2 border-b border-line bg-surface px-4 pt-[env(safe-area-inset-top)] md:hidden">
      <div className="flex items-center gap-2">
        <BrandLink size="sm" />
        <span className="font-display text-sm font-semibold text-fg">kyo-collector</span>
      </div>
      <div className="flex items-center gap-1">
        <Suspense fallback={<MobileFriendsSkeleton />}>
          <MobileFriends />
        </Suspense>
        <Suspense fallback={<UserMenuSkeleton />}>
          <UserMenu placement="header" />
        </Suspense>
      </div>
    </header>
  );
}
