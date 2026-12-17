import { DynamicTemplateEditor } from "@/components/templates/dynamic/dynamic-template-editor";
import { TemplateEditor } from "@/components/templates/editor/template-editor";
import { PillTabs } from "@/components/ui/pill-tabs";
import { requireUser } from "@/lib/auth/dal";
import { listAllAlbums, listAllMembers, listGroups, listTags } from "@/lib/catalog/queries";
import type { RawSearchParams } from "@/lib/collection/params";
import { emptyState } from "@/lib/templates/editor-state";
import { NEW_TEMPLATE_HREF } from "@/lib/templates/links";
import { emptyRuleState } from "@/lib/templates/rule";

const DYNAMIC_HREF = `${NEW_TEMPLATE_HREF}?kind=dynamic`;

export async function NewTemplateContent({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const user = await requireUser(); // усередині await connection()
  const raw = (await searchParams).kind;
  const dynamic = (Array.isArray(raw) ? raw[0] : raw) === "dynamic";
  const [groups, members, albums, tags] = await Promise.all([
    listGroups(),
    listAllMembers(),
    listAllAlbums(),
    dynamic ? listTags() : Promise.resolve([]),
  ]);
  return (
    <div className="space-y-6">
      <PillTabs
        aria-label="Тип темплейту"
        scroll={false}
        items={[
          { href: NEW_TEMPLATE_HREF, label: "Звичайний", current: !dynamic },
          { href: DYNAMIC_HREF, label: "Динамічний", current: dynamic },
        ]}
      />
      {dynamic ? (
        <DynamicTemplateEditor
          mode="create"
          initial={emptyRuleState()}
          userId={user.id}
          groups={groups}
          members={members}
          albums={albums}
          tags={tags}
        />
      ) : (
        <TemplateEditor mode="create" initial={emptyState()} groups={groups} members={members} albums={albums} />
      )}
    </div>
  );
}
