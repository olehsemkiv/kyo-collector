import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { CatalogContent } from "./catalog-content";

export default function AddCatalogPage(props: PageProps<"/add/catalog">) {
  return (
    <Suspense fallback={<Skeleton className="h-64 rounded-panel" />}>
      <CatalogContent searchParams={props.searchParams} />
    </Suspense>
  );
}
