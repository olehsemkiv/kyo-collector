import { Suspense } from "react";
import Link from "next/link";
import { HeaderUser } from "./header-user";
import { FriendsAside } from "@/components/friends/friends-aside";
import { FriendsBar } from "@/components/friends/friends-bar";
import { FriendsBarSkeleton, FriendsListSkeleton } from "@/components/friends/friends-skeleton";

function HeaderUserSkeleton() {
  return <div className="h-8 w-40 animate-pulse rounded-md bg-zinc-100" />;
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="flex items-center justify-between border-b border-zinc-200 bg-white px-6 py-3">
        <div className="flex items-center gap-6">
          <Link href="/" className="font-semibold text-zinc-900">
            kyo-collector
          </Link>
          <nav aria-label="Основна навігація" className="flex gap-4">
            <Link href="/cards" className="text-sm text-zinc-600 hover:text-zinc-900">
              Картки
            </Link>
            <Link href="/catalog" className="text-sm text-zinc-600 hover:text-zinc-900">
              Каталог
            </Link>
          </nav>
        </div>
        <Suspense fallback={<HeaderUserSkeleton />}>
          <HeaderUser />
        </Suspense>
      </header>
      <Suspense fallback={<FriendsBarSkeleton />}>
        <FriendsBar />
      </Suspense>
      <div className="mx-auto flex w-full max-w-7xl flex-1 gap-8 p-6">
        <main className="min-w-0 flex-1">{children}</main>
        <aside className="hidden w-60 shrink-0 xl:block">
          <div className="sticky top-6">
            <Suspense fallback={<FriendsListSkeleton />}>
              <FriendsAside />
            </Suspense>
          </div>
        </aside>
      </div>
    </>
  );
}
