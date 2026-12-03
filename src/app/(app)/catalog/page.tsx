import { Suspense } from "react";
import Link from "next/link";
import { CollectionSkeleton } from "@/components/collection/collection-skeleton";
import { CatalogBrowse } from "./catalog-browse";

export default function CatalogPage(props: PageProps<"/catalog">) {
  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <Link
          href="/add"
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700"
        >
          Додати картку
        </Link>
      </div>
      <Suspense fallback={<CollectionSkeleton catalog />}>
        <CatalogBrowse searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
