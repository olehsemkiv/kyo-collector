import { Suspense } from "react";
import { ProfileSkeleton } from "@/components/stats/stats-skeleton";
import { ProfileContent } from "./profile-content";

export default function ProfilePage(props: PageProps<"/u/[username]">) {
  return (
    <Suspense fallback={<ProfileSkeleton />}>
      <ProfileContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}
