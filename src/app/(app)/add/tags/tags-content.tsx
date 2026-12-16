import { requireUser } from "@/lib/auth/dal";
import { listTags } from "@/lib/catalog/queries";
import { Panel } from "@/components/ui/panel";
import { CreateForm } from "../catalog/create-form";
import { TagCloud } from "../catalog/tag-cloud";

const SECTION_H = "text-base font-semibold text-fg";
const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "uk");

/** Вкладка «Теги»: додавання тегу, основні (системні) окремо від решти. */
export async function TagsContent() {
  const user = await requireUser();
  const tags = await listTags();
  const system = tags.filter((t) => t.is_system).sort(byName);
  const other = tags.filter((t) => !t.is_system).sort(byName);

  return (
    <Panel className="max-w-[70rem] space-y-8">
      <div className="space-y-3">
        <h2 className={SECTION_H}>Новий тег</h2>
        <div className="max-w-xl">
          <CreateForm key={tags.map((t) => t.id).join()} kind="tag" placeholder="Назва тегу" />
        </div>
      </div>

      <div className="space-y-3">
        <div>
          <h2 className={SECTION_H}>Основні</h2>
          <p className="mt-1 text-sm text-muted">Завжди видно у фільтрах і формі картки. Не змінюються.</p>
        </div>
        <TagCloud tags={system} userId={user.id} />
      </div>

      <div className="space-y-3">
        <div>
          <h2 className={SECTION_H}>
            Інші теги <span className="font-normal text-muted">· {other.length}</span>
          </h2>
          <p className="mt-1 text-sm text-muted">
            У фільтрах і формі — у списку «Інші теги…». Свої теги можна перейменувати або видалити.
          </p>
        </div>
        {other.length === 0 ? (
          <p className="text-sm text-muted">Інших тегів ще немає</p>
        ) : (
          <TagCloud tags={other} userId={user.id} />
        )}
      </div>
    </Panel>
  );
}
