import { notFound } from "next/navigation";
import { GroupStatsPageView } from "@/components/groups/group-stats-page-view";
import { isUuid } from "@/lib/catalog/validation";
import { resolveGroupsOwner } from "@/lib/groups/owner";

export async function UserGroupStatsContent({
  params,
}: {
  params: Promise<{ username: string; id: string }>;
}) {
  const { username, id } = await params;
  if (!isUuid(id)) notFound();
  const ctx = await resolveGroupsOwner({ kind: "user", segment: username });
  return <GroupStatsPageView groupId={id.toLowerCase()} ctx={ctx} />;
}
