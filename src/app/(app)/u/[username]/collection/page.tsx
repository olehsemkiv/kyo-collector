import { Suspense } from "react";
import { CollectionSkeleton } from "@/components/collection/collection-skeleton";
import { UserCollectionContent } from "./user-collection-content";

export default function UserCollectionPage(props: PageProps<"/u/[username]/collection">) {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <div className="h-9 w-64 animate-pulse rounded-md bg-zinc-100" />
          <CollectionSkeleton />
        </div>
      }
    >
      <UserCollectionContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}
