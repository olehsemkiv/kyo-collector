import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/dal";
import type { RawSearchParams } from "@/lib/collection/params";
import { getProfileByUsername } from "@/lib/profile/queries";
import { parseUsernameSegment } from "@/lib/friends/params";
import { ProfileView } from "@/components/stats/profile-view";

export async function ProfileContent({
  params,
  searchParams,
}: {
  params: Promise<{ username: string }>;
  searchParams: Promise<RawSearchParams>;
}) {
  const user = await requireUser();
  const { username: rawUsername } = await params;
  const username = parseUsernameSegment(rawUsername);
  if (!username) notFound();

  const owner = await getProfileByUsername(username);
  if (!owner) notFound();

  const rawParams = await searchParams;
  return (
    <ProfileView
      owner={owner}
      isOwner={owner.id === user.id}
      basePath={`/u/${owner.username}`}
      rawParams={rawParams}
    />
  );
}
