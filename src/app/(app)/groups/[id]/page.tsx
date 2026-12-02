import { Suspense } from "react";
import { GroupBinderSkeleton } from "@/components/groups/groups-skeleton";
import { GroupContent } from "./group-content";

export default function GroupPage(props: PageProps<"/groups/[id]">) {
  return (
    <Suspense fallback={<GroupBinderSkeleton />}>
      <GroupContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}
