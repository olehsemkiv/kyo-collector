import Link from "next/link";
import { requireUser } from "@/lib/auth/dal";
import { isUuid } from "@/lib/catalog/validation";
import { getGroupWithChildren, listGroups, listTags } from "@/lib/catalog/queries";
import { CreateForm } from "./create-form";
import { ItemRow } from "./item-row";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

export async function CatalogContent({ searchParams }: { searchParams: SearchParams }) {
  const user = await requireUser();
  const params = await searchParams;
  const raw = Array.isArray(params.group) ? params.group[0] : params.group;
  const groupId = raw && isUuid(raw) ? raw : null;

  const [groups, tags, selected] = await Promise.all([
    listGroups(),
    listTags(),
    groupId ? getGroupWithChildren(groupId) : Promise.resolve(null),
  ]);

  return (
    <div className="space-y-10">
      <div className="grid grid-cols-1 gap-8 md:grid-cols-[16rem_1fr]">
        <aside className="space-y-4">
          <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500">
            Групи
          </h2>
          {groups.length === 0 ? (
            <p className="text-sm text-zinc-500">Груп ще немає</p>
          ) : (
            <ul className="space-y-1">
              {groups.map((g) => (
                <li key={g.id}>
                  <Link
                    href={`/catalog?group=${g.id}`}
                    aria-current={g.id === groupId ? "page" : undefined}
                    className={`block rounded-md px-3 py-2 text-sm ${
                      g.id === groupId
                        ? "bg-zinc-900 text-white"
                        : "text-zinc-700 hover:bg-zinc-100"
                    }`}
                  >
                    <span className="block truncate" title={g.name}>
                      {g.name}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {/* key: скинути стару помилку, коли список груп змінився (додали/видалили) */}
          <CreateForm
            key={groups.map((g) => g.id).join()}
            kind="group"
            placeholder="Нова група"
          />
        </aside>

        <section className="min-w-0 space-y-8">
          {!raw ? (
            <p className="text-sm text-zinc-500">Оберіть групу</p>
          ) : !selected ? (
            <p className="text-sm text-zinc-500">Групу не знайдено</p>
          ) : (
            <>
              <ItemRow
                key={selected.group.id}
                heading
                kind="group"
                item={{ id: selected.group.id, label: selected.group.name }}
                canEdit={selected.group.created_by === user.id}
                confirmText={`Видалити групу «${selected.group.name}»?`}
              />
              <Link
                href={`/groups/${selected.group.id}`}
                className="-mt-4 inline-block text-sm text-zinc-600 underline"
              >
                Статистика групи →
              </Link>

              <div className="space-y-3">
                <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500">
                  Учасниці
                </h2>
                {selected.members.length === 0 ? (
                  <p className="text-sm text-zinc-500">Учасниць ще немає</p>
                ) : (
                  <ul className="divide-y divide-zinc-100">
                    {selected.members.map((m) => (
                      <li key={m.id} className="py-2">
                        <ItemRow
                          kind="member"
                          item={{ id: m.id, label: m.name }}
                          canEdit={m.created_by === user.id}
                          confirmText={`Видалити учасницю «${m.name}»?`}
                        />
                      </li>
                    ))}
                  </ul>
                )}
                <CreateForm
                  key={selected.group.id}
                  kind="member"
                  groupId={selected.group.id}
                  placeholder="Нова учасниця"
                />
              </div>

              <div className="space-y-3">
                <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500">
                  Альбоми
                </h2>
                {selected.albums.length === 0 ? (
                  <p className="text-sm text-zinc-500">Альбомів ще немає</p>
                ) : (
                  <ul className="divide-y divide-zinc-100">
                    {selected.albums.map((a) => (
                      <li key={a.id} className="py-2">
                        <ItemRow
                          kind="album"
                          item={{ id: a.id, label: a.title, year: a.year }}
                          canEdit={a.created_by === user.id}
                          confirmText={`Видалити альбом «${a.title}»?`}
                        />
                      </li>
                    ))}
                  </ul>
                )}
                <CreateForm
                  key={selected.group.id}
                  kind="album"
                  groupId={selected.group.id}
                  placeholder="Новий альбом"
                />
              </div>
            </>
          )}
        </section>
      </div>

      <section className="space-y-3">
        <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500">Теги</h2>
        <ul className="max-w-xl divide-y divide-zinc-100">
          {tags.map((t) => (
            <li key={t.id} className="py-2">
              {t.is_system ? (
                <div className="flex items-center gap-2 text-sm text-zinc-900">
                  <span className="min-w-0 break-words">{t.name}</span>
                  <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-xs text-zinc-500">
                    системний
                  </span>
                </div>
              ) : (
                <ItemRow
                  kind="tag"
                  item={{ id: t.id, label: t.name }}
                  canEdit={t.created_by === user.id}
                  confirmText={`Видалити тег «${t.name}»?`}
                />
              )}
            </li>
          ))}
        </ul>
        <div className="max-w-xl">
          <CreateForm
            key={tags.map((t) => t.id).join()}
            kind="tag"
            placeholder="Новий тег"
          />
        </div>
      </section>
    </div>
  );
}
