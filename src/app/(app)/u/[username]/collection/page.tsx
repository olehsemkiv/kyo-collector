import { Suspense } from "react";
import { CollectionSkeleton } from "@/components/collection/collection-skeleton";
import { Skeleton } from "@/components/ui/skeleton";
import { UserCollectionContent } from "./user-collection-content";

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
