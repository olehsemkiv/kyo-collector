import { Suspense } from "react";
import { GroupStatsSkeleton } from "@/components/stats/stats-skeleton";
import { GroupContent } from "./group-content";

export default function GroupPage(props: PageProps<"/groups/[id]">) {
  return (
    <Suspense fallback={<GroupStatsSkeleton />}>
      <GroupContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}
