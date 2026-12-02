import { Suspense } from "react";
import { MyGroupsSkeleton } from "@/components/groups/groups-skeleton";
import { MyGroupsContent } from "./my-groups-content";

export default function MyGroupsPage() {
  return (
    <Suspense fallback={<MyGroupsSkeleton />}>
      <MyGroupsContent />
    </Suspense>
  );
}
