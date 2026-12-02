import { MyGroupsView } from "@/components/groups/my-groups-view";
import { resolveGroupsOwner } from "@/lib/groups/owner";

export async function UserGroupsContent({ params }: { params: Promise<{ username: string }> }) {
  const ctx = await resolveGroupsOwner({ kind: "user", segment: (await params).username });
  return <MyGroupsView ctx={ctx} />;
}
