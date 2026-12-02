import { notFound } from "next/navigation";
import { GroupBinderView } from "@/components/groups/group-binder-view";
import { isUuid } from "@/lib/catalog/validation";
import type { RawSearchParams } from "@/lib/collection/params";
import { resolveGroupsOwner } from "@/lib/groups/owner";

export async function UserGroupContent({
  params,
  searchParams,
}: {
  params: Promise<{ username: string; id: string }>;
  searchParams: Promise<RawSearchParams>;
}) {
  const { username, id } = await params;
  if (!isUuid(id)) notFound();
  const ctx = await resolveGroupsOwner({ kind: "user", segment: username });
  return <GroupBinderView groupId={id.toLowerCase()} ctx={ctx} rawParams={await searchParams} />;
}
