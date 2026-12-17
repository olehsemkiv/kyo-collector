import { notFound } from "next/navigation";
import { InlineAlert } from "@/components/ui/inline-alert";
import { DynamicTemplateEditor } from "@/components/templates/dynamic/dynamic-template-editor";
import { TemplateEditor } from "@/components/templates/editor/template-editor";
import { requireUser } from "@/lib/auth/dal";
import { listAllAlbums, listAllMembers, listGroups, listTags } from "@/lib/catalog/queries";
import { isUuid } from "@/lib/catalog/validation";
import { CATALOG_UNAVAILABLE_MESSAGE, catalogUnavailable, ruleFormFromTemplate } from "@/lib/templates/rule";
import { initialFromDetail } from "@/lib/templates/editor-state";
import { getTemplate, listTemplateItems, listTemplates } from "@/lib/templates/queries";

export async function EditTemplateContent({ params }: { params: Promise<{ id: string }> }) {
  const { id: rawId } = await params;
  if (!isUuid(rawId)) notFound();
  const id = rawId.toLowerCase();
  const user = await requireUser(); // усередині await connection()
  const [template, summary, groups, members, albums] = await Promise.all([
    getTemplate(id),
    listTemplates(user.id, "all", id),
    listGroups(),
    listAllMembers(),
    listAllAlbums(),
  ]);
  // Чужий темплейт — 404 (редагує лише автор).
  if (!template || template.created_by !== user.id) notFound();
  if (template.kind === "dynamic" && template.rule) {
    const tags = await listTags();
    const catalog = { groups, members, albums, tags };
    // Збій читання каталогу ([]) не можна плутати з «усе видалено»: форма скинула б гурт і виключення.
    if (catalogUnavailable(template.rule, catalog)) {
      return <InlineAlert tone="danger">{CATALOG_UNAVAILABLE_MESSAGE}</InlineAlert>;
    }
    const { state, dropped } = ruleFormFromTemplate(
      { title: template.title, description: template.description, rule: template.rule },
      catalog,
    );
    const saves = summary.items.find((t) => t.id === id)?.saves_count ?? 0;
    return (
      <DynamicTemplateEditor
        mode="edit"
        templateId={id}
        initial={state}
        userId={user.id}
        savesCount={saves}
        dropped={dropped}
        groups={groups}
        members={members}
        albums={albums}
        tags={tags}
      />
    );
  }
  const itemsRes = await listTemplateItems(id, user.id);
  // Без карток зберегти не можна: інакше збереження стерло б їх.
  if (itemsRes.error) {
    return (
      <InlineAlert tone="danger">
        Не вдалося завантажити картки темплейту. Спробуйте оновити сторінку.
      </InlineAlert>
    );
  }
  let n = 0;
  const initial = initialFromDetail(template, itemsRes.items, () => `s${++n}`);
  const savesCount = summary.items.find((t) => t.id === id)?.saves_count ?? 0;
  return (
    <TemplateEditor
      mode="edit"
      templateId={id}
      initial={initial}
      savesCount={savesCount}
      groups={groups}
      members={members}
      albums={albums}
    />
  );
}
