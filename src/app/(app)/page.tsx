import type { Metadata } from "next";
import { HOME_TITLE } from "@/lib/metadata/titles";
import { Suspense } from "react";
import { ProfileSkeleton } from "@/components/stats/stats-skeleton";
import { HomeProfile } from "./home-profile";

export const metadata: Metadata = { title: HOME_TITLE };

export default function HomePage(props: PageProps<"/">) {
  return (
    <Suspense fallback={<ProfileSkeleton />}>
      <HomeProfile searchParams={props.searchParams} />
    </Suspense>
  );
}
