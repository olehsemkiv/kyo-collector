import { Suspense } from "react";
import { CatalogContent } from "./catalog-content";

export default function CatalogPage(props: PageProps<"/catalog">) {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold text-zinc-900">Каталог</h1>
      <Suspense fallback={<div className="h-64 animate-pulse rounded-md bg-zinc-100" />}>
        <CatalogContent searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
