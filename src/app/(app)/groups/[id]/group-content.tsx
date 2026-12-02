import { notFound } from "next/navigation";
import { GroupBinderView } from "@/components/groups/group-binder-view";
import { isUuid } from "@/lib/catalog/validation";
import type { RawSearchParams } from "@/lib/collection/params";
import { resolveGroupsOwner } from "@/lib/groups/owner";

export async function GroupContent({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<RawSearchParams>;
}) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const ctx = await resolveGroupsOwner({ kind: "me" });
  return <GroupBinderView groupId={id.toLowerCase()} ctx={ctx} rawParams={await searchParams} />;
}
