import type { Metadata } from "next";
import { friendGroupMetadata } from "@/lib/metadata/resolvers";
import { Suspense } from "react";
import { GroupStatsSkeleton } from "@/components/stats/stats-skeleton";
import { UserGroupStatsContent } from "./user-group-stats-content";

export function generateMetadata(props: PageProps<"/u/[username]/groups/[id]/stats">): Promise<Metadata> {
  return friendGroupMetadata(props, true);
}

export default function UserGroupStatsPage(props: PageProps<"/u/[username]/groups/[id]/stats">) {
  return (
    <Suspense fallback={<GroupStatsSkeleton />}>
      <UserGroupStatsContent params={props.params} />
    </Suspense>
  );
}
