import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/dal";
import { isUuid } from "@/lib/catalog/validation";
import { getGroupBasic } from "@/lib/catalog/queries";
import { GroupStatsView } from "@/components/stats/group-stats-view";

export async function GroupContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  if (!isUuid(id)) notFound();
  const group = await getGroupBasic(id.toLowerCase());
  if (!group) notFound();

  return (
    <div className="space-y-6">
      <GroupStatsView
        ownerId={user.id}
        isOwner
        group={{ id: group.id, name: group.name }}
      />
      <Link href={`/catalog?group=${group.id}`} className="inline-block text-sm text-zinc-600 underline">
        Каталог групи
      </Link>
    </div>
  );
}
