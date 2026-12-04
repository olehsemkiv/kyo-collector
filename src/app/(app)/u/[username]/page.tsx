import type { Metadata } from "next";
import { friendMetadata } from "@/lib/metadata/resolvers";
import { Suspense } from "react";
import { ProfileSkeleton } from "@/components/stats/stats-skeleton";
import { ProfileContent } from "./profile-content";

export function generateMetadata(props: PageProps<"/u/[username]">): Promise<Metadata> {
  return friendMetadata(props, "profile");
}

export default function ProfilePage(props: PageProps<"/u/[username]">) {
  return (
    <Suspense fallback={<ProfileSkeleton />}>
      <ProfileContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}
