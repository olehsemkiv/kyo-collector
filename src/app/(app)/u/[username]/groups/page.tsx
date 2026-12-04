import type { Metadata } from "next";
import { friendMetadata } from "@/lib/metadata/resolvers";
import { Suspense } from "react";
import { MyGroupsSkeleton } from "@/components/groups/groups-skeleton";
import { UserGroupsContent } from "./user-groups-content";

export function generateMetadata(props: PageProps<"/u/[username]/groups">): Promise<Metadata> {
  return friendMetadata(props, "groups");
}

export default function UserGroupsPage(props: PageProps<"/u/[username]/groups">) {
  return (
    <Suspense fallback={<MyGroupsSkeleton />}>
      <UserGroupsContent params={props.params} />
    </Suspense>
  );
}
