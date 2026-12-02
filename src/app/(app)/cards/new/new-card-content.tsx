import Link from "next/link";
import { requireUser } from "@/lib/auth/dal";
import {
  listAllAlbums,
  listAllMembers,
  listGroups,
  listTags,
} from "@/lib/catalog/queries";
import { CardForm } from "../card-form";

export async function NewCardContent() {
  const user = await requireUser();
  const [groups, members, albums, tags] = await Promise.all([
    listGroups(),
    listAllMembers(),
    listAllAlbums(),
    listTags(),
  ]);

  if (groups.length === 0) {
    return (
      <p className="text-sm text-zinc-600">
        Спершу додайте групу в{" "}
        <Link href="/catalog" className="underline">
          каталозі
        </Link>
        .
      </p>
    );
  }

  return (
    <div className="max-w-2xl">
      <CardForm
        mode="create"
        userId={user.id}
        groups={groups}
        members={members}
        albums={albums}
        tags={tags}
      />
    </div>
  );
}
