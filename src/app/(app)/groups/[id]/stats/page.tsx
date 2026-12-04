import type { Metadata } from "next";
import { groupMetadata } from "@/lib/metadata/resolvers";
import { Suspense } from "react";
import { GroupStatsSkeleton } from "@/components/stats/stats-skeleton";
import { StatsContent } from "./stats-content";

export function generateMetadata(props: PageProps<"/groups/[id]/stats">): Promise<Metadata> {
  return groupMetadata(props, true);
}

export default function GroupStatsPage(props: PageProps<"/groups/[id]/stats">) {
  return (
    <Suspense fallback={<GroupStatsSkeleton />}>
      <StatsContent params={props.params} />
    </Suspense>
  );
}
