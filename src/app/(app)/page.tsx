import { Suspense } from "react";
import { ProfileSkeleton } from "@/components/stats/stats-skeleton";
import { HomeProfile } from "./home-profile";

export default function HomePage(props: PageProps<"/">) {
  return (
    <Suspense fallback={<ProfileSkeleton />}>
      <HomeProfile searchParams={props.searchParams} />
    </Suspense>
  );
}
