import { TemplateEditor } from "@/components/templates/editor/template-editor";
import { requireUser } from "@/lib/auth/dal";
import { listAllAlbums, listAllMembers, listGroups } from "@/lib/catalog/queries";
import { emptyState } from "@/lib/templates/editor-state";

export async function NewTemplateContent() {
  await requireUser(); // усередині await connection()
  const [groups, members, albums] = await Promise.all([listGroups(), listAllMembers(), listAllAlbums()]);
  return (
    <TemplateEditor mode="create" initial={emptyState()} groups={groups} members={members} albums={albums} />
  );
}
