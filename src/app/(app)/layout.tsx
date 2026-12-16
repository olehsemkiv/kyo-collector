import { Suspense } from "react";
import { UnsavedChangesProvider } from "@/components/navigation/unsaved-changes";
import { Sidebar } from "./sidebar";
import { MobileHeader } from "./mobile-header";
import { MobileNav, MobileNavFallback } from "./mobile-nav";

/**
 * Каркас: сайдбар (md+) або міні-шапка + нижня панель (< md). Дані друзів і користувача
 * беруться «безпечними» функціями (не кидають) усередині Suspense — layout не ламається.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <UnsavedChangesProvider>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-control focus:bg-surface focus:px-3 focus:py-2 focus:text-sm focus:text-fg focus:shadow-pop"
      >
        Перейти до вмісту
      </a>
      <Sidebar />
      <MobileHeader />
      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 pb-[calc(4rem+env(safe-area-inset-bottom)+1rem)] outline-none focus:outline-none md:pb-0 md:pl-20"
      >
        <div className="mx-auto w-full max-w-[88rem] px-4 py-6 md:px-6 xl:px-8">{children}</div>
      </main>
      <Suspense fallback={<MobileNavFallback />}>
        <MobileNav />
      </Suspense>
    </UnsavedChangesProvider>
  );
}
