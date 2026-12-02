import { Suspense } from "react";
import { GroupStatsSkeleton } from "@/components/stats/stats-skeleton";
import { UserGroupStatsContent } from "./user-group-stats-content";

export default function UserGroupStatsPage(props: PageProps<"/u/[username]/groups/[id]/stats">) {
  return (
    <Suspense fallback={<GroupStatsSkeleton />}>
      <UserGroupStatsContent params={props.params} />
    </Suspense>
  );
}
