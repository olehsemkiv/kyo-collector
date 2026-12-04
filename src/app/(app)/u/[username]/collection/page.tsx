import type { Metadata } from "next";
import { friendMetadata } from "@/lib/metadata/resolvers";
import { Suspense } from "react";
import { CollectionSkeleton } from "@/components/collection/collection-skeleton";
import { Skeleton } from "@/components/ui/skeleton";
import { UserCollectionContent } from "./user-collection-content";

export function generateMetadata(props: PageProps<"/u/[username]/collection">): Promise<Metadata> {
  return friendMetadata(props, "collection");
}

export default function UserCollectionPage(props: PageProps<"/u/[username]/collection">) {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <Skeleton className="h-12 w-64" />
          <CollectionSkeleton />
        </div>
      }
    >
      <UserCollectionContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}
