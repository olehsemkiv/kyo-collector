import { Suspense } from "react";
import Link from "next/link";
import { CollectionSkeleton } from "@/components/collection/collection-skeleton";
import { MyCollection } from "./my-collection";

export default function CardsPage(props: PageProps<"/cards">) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-zinc-900">Моя колекція</h1>
        <Link
          href="/cards/new"
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700"
        >
          Додати картку
        </Link>
      </div>
      <Suspense fallback={<CollectionSkeleton />}>
        <MyCollection searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
