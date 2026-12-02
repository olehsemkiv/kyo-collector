import { requireUser } from "@/lib/auth/dal";
import type { RawSearchParams } from "@/lib/collection/params";
import { ProfileView } from "@/components/stats/profile-view";

export async function HomeProfile({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const user = await requireUser();
  const rawParams = await searchParams;
  return <ProfileView owner={user.profile} isOwner basePath="/" rawParams={rawParams} />;
}
