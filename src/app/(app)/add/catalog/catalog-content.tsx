import Link from "next/link";
import { requireUser } from "@/lib/auth/dal";
import { isUuid } from "@/lib/catalog/validation";
import { getGroupWithChildren, listGroups, listTags } from "@/lib/catalog/queries";
import { CatalogImage } from "@/components/catalog-image";
import { groupKindLabel } from "@/lib/catalog/display";
import { CreateForm } from "./create-form";
import { ImageUploader } from "./image-uploader";
import { ItemRow } from "./item-row";
import { KindToggle } from "./kind-toggle";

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
            Гурти й виконавці
          </h2>
          {groups.length === 0 ? (
            <p className="text-sm text-zinc-500">Гуртів і виконавців ще немає</p>
          ) : (
            <ul className="space-y-1">
              {groups.map((g) => (
                <li key={g.id}>
                  <Link
                    href={`/add/catalog?group=${g.id}`}
                    aria-current={g.id === groupId ? "page" : undefined}
                    className={`block rounded-md px-3 py-2 text-sm ${
                      g.id === groupId
                        ? "bg-zinc-900 text-white"
                        : "text-zinc-700 hover:bg-zinc-100"
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <span className="block min-w-0 truncate" title={g.name}>
                        {g.name}
                      </span>
                      {g.kind === "solo" && (
                        <span
                          className={`shrink-0 rounded px-1.5 py-0.5 text-xs ${
                            g.id === groupId ? "bg-zinc-700 text-zinc-100" : "bg-zinc-100 text-zinc-500"
                          }`}
                        >
                          соло
                        </span>
                      )}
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
            placeholder="Новий гурт або виконавець"
          />
        </aside>

        <section className="min-w-0 space-y-8">
          {!raw ? (
            <p className="text-sm text-zinc-500">Оберіть гурт або виконавця</p>
          ) : !selected ? (
            <p className="text-sm text-zinc-500">Гурт не знайдено</p>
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
              <div className="-mt-4 flex flex-wrap items-center gap-3 text-sm text-zinc-600">
                <span>{groupKindLabel(selected.group.kind)}</span>
                {selected.group.created_by === user.id && (
                  <KindToggle
                    key={selected.group.kind}
                    groupId={selected.group.id}
                    kind={selected.group.kind}
                  />
                )}
                <Link href={`/groups/${selected.group.id}`} className="underline">
                  Статистика →
                </Link>
              </div>

              {selected.group.kind === "solo" ? (
                <div className="space-y-3">
                  <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500">
                    Фото виконавця
                  </h2>
                  {selected.members[0] ? (
                    <div className="flex items-center gap-4">
                      <CatalogImage
                        path={selected.members[0].photo_path}
                        alt={selected.group.name}
                        sizes="96px"
                        className="size-24"
                      />
                      {selected.members[0].created_by === user.id && (
                        <ImageUploader
                          key={selected.members[0].photo_path ?? "none"}
                          kind="member"
                          id={selected.members[0].id}
                          userId={user.id}
                          currentPath={selected.members[0].photo_path}
                          label={selected.group.name}
                        />
                      )}
                    </div>
                  ) : (
                    <p className="text-sm text-zinc-500">Учасницю ще не створено</p>
                  )}
                </div>
              ) : (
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
                            item={{ id: m.id, label: m.name, imagePath: m.photo_path }}
                            canEdit={m.created_by === user.id}
                            confirmText={`Видалити учасницю «${m.name}»?`}
                            extra={
                              m.created_by === user.id ? (
                                <div className="pl-[3.25rem]">
                                  <ImageUploader
                                    key={m.photo_path ?? "none"}
                                    kind="member"
                                    id={m.id}
                                    userId={user.id}
                                    currentPath={m.photo_path}
                                    label={m.name}
                                  />
                                </div>
                              ) : undefined
                            }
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
              )}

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
                          item={{
                            id: a.id,
                            label: a.title,
                            year: a.year,
                            releaseDate: a.release_date,
                            imagePath: a.cover_path,
                          }}
                          canEdit={a.created_by === user.id}
                          confirmText={`Видалити альбом «${a.title}»?`}
                          extra={
                            a.created_by === user.id ? (
                              <div className="pl-[3.25rem]">
                                <ImageUploader
                                  key={a.cover_path ?? "none"}
                                  kind="album"
                                  id={a.id}
                                  userId={user.id}
                                  currentPath={a.cover_path}
                                  label={a.title}
                                />
                              </div>
                            ) : undefined
                          }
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
