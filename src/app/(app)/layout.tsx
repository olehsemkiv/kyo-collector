import { Suspense } from "react";
import Link from "next/link";
import { HeaderUser } from "./header-user";

function HeaderUserSkeleton() {
  return <div className="h-8 w-40 animate-pulse rounded-md bg-zinc-100" />;
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="flex items-center justify-between border-b border-zinc-200 bg-white px-6 py-3">
        <Link href="/" className="font-semibold text-zinc-900">
          kyo-collector
        </Link>
        <Suspense fallback={<HeaderUserSkeleton />}>
          <HeaderUser />
        </Suspense>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 p-6">{children}</main>
    </>
  );
}
