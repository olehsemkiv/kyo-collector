import { Suspense } from "react";
import { GroupStatsSkeleton } from "@/components/stats/stats-skeleton";
import { StatsContent } from "./stats-content";

export default function GroupStatsPage(props: PageProps<"/groups/[id]/stats">) {
  return (
    <Suspense fallback={<GroupStatsSkeleton />}>
      <StatsContent params={props.params} />
    </Suspense>
  );
}
