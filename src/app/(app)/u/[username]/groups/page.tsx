import { Suspense } from "react";
import { MyGroupsSkeleton } from "@/components/groups/groups-skeleton";
import { UserGroupsContent } from "./user-groups-content";

export default function UserGroupsPage(props: PageProps<"/u/[username]/groups">) {
  return (
    <Suspense fallback={<MyGroupsSkeleton />}>
      <UserGroupsContent params={props.params} />
    </Suspense>
  );
}
