import Link from "next/link";
import { Users } from "lucide-react";
import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { requireUser } from "@/lib/auth/dal";
import {
  listAllAlbums,
  listAllMembers,
  listGroups,
  listTags,
} from "@/lib/catalog/queries";
import { CardForm } from "../cards/card-form";

export async function AddCardContent() {
  const user = await requireUser();
  const [groups, members, albums, tags] = await Promise.all([
    listGroups(),
    listAllMembers(),
    listAllAlbums(),
    listTags(),
  ]);

  if (groups.length === 0) {
    return (
      <EmptyState
        icon={Users}
        title="Спершу додайте групу"
        description="Без групи картку не можна створити."
        action={
          <Link href="/add/catalog" className={buttonClasses({ variant: "secondary" })}>
            Вкладка «Гурти, учасниці, альбоми, теги»
          </Link>
        }
      />
    );
  }

  return (
    <div className="max-w-[70rem]">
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
