import type { Metadata } from "next";
import { PAGE_TITLES } from "@/lib/metadata/titles";
import { Suspense } from "react";
import { MyGroupsSkeleton } from "@/components/groups/groups-skeleton";
import { MyGroupsContent } from "./my-groups-content";

export const metadata: Metadata = { title: PAGE_TITLES.groups };

export default function MyGroupsPage() {
  return (
    <Suspense fallback={<MyGroupsSkeleton />}>
      <MyGroupsContent />
    </Suspense>
  );
}
