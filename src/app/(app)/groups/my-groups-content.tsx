import { MyGroupsView } from "@/components/groups/my-groups-view";
import { resolveGroupsOwner } from "@/lib/groups/owner";

export async function MyGroupsContent() {
  const ctx = await resolveGroupsOwner({ kind: "me" });
  return <MyGroupsView ctx={ctx} />;
}
