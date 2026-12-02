import { Suspense } from "react";
import { GroupBinderSkeleton } from "@/components/groups/groups-skeleton";
import { UserGroupContent } from "./user-group-content";

export default function UserGroupPage(props: PageProps<"/u/[username]/groups/[id]">) {
  return (
    <Suspense fallback={<GroupBinderSkeleton />}>
      <UserGroupContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}
