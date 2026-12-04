import type { Metadata } from "next";
import { groupMetadata } from "@/lib/metadata/resolvers";
import { Suspense } from "react";
import { GroupBinderSkeleton } from "@/components/groups/groups-skeleton";
import { GroupContent } from "./group-content";

export function generateMetadata(props: PageProps<"/groups/[id]">): Promise<Metadata> {
  return groupMetadata(props);
}

export default function GroupPage(props: PageProps<"/groups/[id]">) {
  return (
    <Suspense fallback={<GroupBinderSkeleton />}>
      <GroupContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}
