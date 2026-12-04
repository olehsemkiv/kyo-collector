import type { Metadata } from "next";
import { friendGroupMetadata } from "@/lib/metadata/resolvers";
import { Suspense } from "react";
import { GroupBinderSkeleton } from "@/components/groups/groups-skeleton";
import { UserGroupContent } from "./user-group-content";

export function generateMetadata(props: PageProps<"/u/[username]/groups/[id]">): Promise<Metadata> {
  return friendGroupMetadata(props);
}

export default function UserGroupPage(props: PageProps<"/u/[username]/groups/[id]">) {
  return (
    <Suspense fallback={<GroupBinderSkeleton />}>
      <UserGroupContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}
