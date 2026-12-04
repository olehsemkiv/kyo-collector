import type { Metadata } from "next";
import { PAGE_TITLES } from "@/lib/metadata/titles";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: PAGE_TITLES.login };

export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-sm space-y-6 rounded-panel border border-line bg-surface p-8">
        <div className="flex flex-col items-center gap-4 text-center">
          <span
            aria-hidden="true"
            className="inline-flex size-14 items-center justify-center rounded-panel bg-linear-to-br from-accent to-accent-hover font-display text-lg font-bold text-on-accent"
          >
            kyo
          </span>
          <div className="space-y-1">
            <h1 className="font-display text-2xl font-semibold tracking-[-0.01em] text-fg">kyo-collector</h1>
            <p className="text-sm text-muted">Трекер колекції K-pop фотокарток</p>
          </div>
        </div>
        <Suspense fallback={<Skeleton className="h-10" />}>
          <LoginForm />
        </Suspense>
      </div>
    </main>
  );
}
