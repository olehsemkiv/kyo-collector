import { notFound } from "next/navigation";
import { GroupStatsPageView } from "@/components/groups/group-stats-page-view";
import { isUuid } from "@/lib/catalog/validation";
import { resolveGroupsOwner } from "@/lib/groups/owner";

export async function StatsContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const ctx = await resolveGroupsOwner({ kind: "me" });
  return <GroupStatsPageView groupId={id.toLowerCase()} ctx={ctx} />;
}
