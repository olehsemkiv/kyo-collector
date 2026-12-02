import { Suspense } from "react";
import Link from "next/link";
import { requireUser } from "@/lib/auth/dal";

async function Greeting() {
  const { profile } = await requireUser();
  return (
    <div className="space-y-2">
      <h1 className="text-2xl font-semibold text-zinc-900">
        Привіт, {profile.display_name}
      </h1>
      <Link href="/settings" className="text-sm text-zinc-600 underline">
        Налаштування профілю
      </Link>
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<div className="h-16 w-64 animate-pulse rounded-md bg-zinc-100" />}>
      <Greeting />
    </Suspense>
  );
}
