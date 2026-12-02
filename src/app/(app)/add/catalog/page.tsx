import { Suspense } from "react";
import { CatalogContent } from "./catalog-content";

export default function AddCatalogPage(props: PageProps<"/add/catalog">) {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-md bg-zinc-100" />}>
      <CatalogContent searchParams={props.searchParams} />
    </Suspense>
  );
}
