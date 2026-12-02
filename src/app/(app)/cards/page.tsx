import { Suspense } from "react";
import Link from "next/link";
import { CardsGrid } from "./cards-grid";

function GridSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
      {Array.from({ length: 10 }, (_, i) => (
        <div key={i} className="aspect-[55/85] animate-pulse rounded-md bg-zinc-100" />
      ))}
    </div>
  );
}

export default function CardsPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-zinc-900">Мої картки</h1>
        <Link
          href="/cards/new"
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700"
        >
          Додати картку
        </Link>
      </div>
      <Suspense fallback={<GridSkeleton />}>
        <CardsGrid />
      </Suspense>
    </div>
  );
}
