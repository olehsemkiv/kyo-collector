import type { Metadata } from "next";
import { PAGE_TITLES } from "@/lib/metadata/titles";
import { Suspense } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { CollectionSkeleton } from "@/components/collection/collection-skeleton";
import { buttonClasses } from "@/components/ui/button";
import { CatalogBrowse } from "./catalog-browse";

export const metadata: Metadata = { title: PAGE_TITLES.catalog };

export default function CatalogPage(props: PageProps<"/catalog">) {
  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <Link href="/add" className={buttonClasses()}>
          <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
          Додати картку
        </Link>
      </div>
      <Suspense fallback={<CollectionSkeleton catalog />}>
        <CatalogBrowse searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
