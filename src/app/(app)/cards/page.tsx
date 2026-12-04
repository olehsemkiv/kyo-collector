import type { Metadata } from "next";
import { PAGE_TITLES } from "@/lib/metadata/titles";
import { Suspense } from "react";
import Link from "next/link";
import { GalleryVerticalEnd, Plus } from "lucide-react";
import { CollectionSkeleton } from "@/components/collection/collection-skeleton";
import { buttonClasses } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { MyCollection } from "./my-collection";

export const metadata: Metadata = { title: PAGE_TITLES.cards };

export default function CardsPage(props: PageProps<"/cards">) {
  return (
    <div>
      <PageHeader
        icon={GalleryVerticalEnd}
        title="Моя колекція"
        actions={
          <Link href="/add" className={buttonClasses()}>
            <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
            Додати картку
          </Link>
        }
      />
      <Suspense fallback={<CollectionSkeleton />}>
        <MyCollection searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
