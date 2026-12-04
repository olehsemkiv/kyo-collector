import type { Metadata } from "next";
import { PAGE_TITLES } from "@/lib/metadata/titles";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { CatalogContent } from "./catalog-content";

export const metadata: Metadata = { title: PAGE_TITLES.addCatalog };

export default function AddCatalogPage(props: PageProps<"/add/catalog">) {
  return (
    <Suspense fallback={<Skeleton className="h-64 rounded-panel" />}>
      <CatalogContent searchParams={props.searchParams} />
    </Suspense>
  );
}
