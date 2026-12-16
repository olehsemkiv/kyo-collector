import Link from "next/link";
import { ChartPie, MousePointerClick, SearchX } from "lucide-react";
import { requireUser } from "@/lib/auth/dal";
import { isUuid } from "@/lib/catalog/validation";
import { getGroupWithChildren, listGroups, listTags } from "@/lib/catalog/queries";
import { CatalogImage } from "@/components/catalog-image";
import { groupKindLabel } from "@/lib/catalog/display";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Panel } from "@/components/ui/panel";
import { CreateForm } from "./create-form";
import { ImageUploader } from "./image-uploader";
import { ItemRow } from "./item-row";
import { KindToggle } from "./kind-toggle";

const SECTION_H = "text-base font-semibold text-fg";
const LINK_PLAIN =
  "rounded-control text-accent-ink underline decoration-transparent underline-offset-4 interactive hover:decoration-current focus-visible:focus-ring";
const DIVIDE = "divide-y divide-line";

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
      <div className="grid grid-cols-1 gap-8 md:grid-cols-[18rem_1fr]">
        <Panel as="aside" title="Гурти й виконавці" className="space-y-4 self-start">
          {groups.length === 0 ? (
            <p className="text-sm text-muted">Гуртів і виконавців ще немає</p>
          ) : (
            <ul className="space-y-1">
              {groups.map((g) => (
                <li key={g.id}>
                  <Link
                    href={`/add/catalog?group=${g.id}`}
                    aria-current={g.id === groupId ? "page" : undefined}
                    className={`block rounded-control px-3 py-2 text-sm interactive focus-visible:focus-ring ${
                      g.id === groupId
                        ? "bg-accent-soft font-medium text-accent-ink"
                        : "text-muted hover:bg-surface-2 hover:text-fg"
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <span className="block min-w-0 truncate" title={g.name}>
                        {g.name}
                      </span>
                      {g.kind === "solo" && (
                        <Badge className="shrink-0">соло</Badge>
                      )}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <div className="border-t border-line pt-4">
            {/* key: скинути стару помилку, коли список груп змінився (додали/видалили) */}
            <CreateForm
              key={groups.map((g) => g.id).join()}
              kind="group"
              placeholder="Назва"
            />
          </div>
        </Panel>

        <Panel className="min-w-0 space-y-8">
          {!raw ? (
            <EmptyState icon={MousePointerClick} title="Оберіть гурт або виконавця" />
          ) : !selected ? (
            <EmptyState icon={SearchX} title="Гурт не знайдено" />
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
              <div className="-mt-4 flex flex-wrap items-center gap-3 text-sm text-muted">
                <span>{groupKindLabel(selected.group.kind)}</span>
                {selected.group.created_by === user.id && (
                  <KindToggle
                    key={selected.group.kind}
                    groupId={selected.group.id}
                    kind={selected.group.kind}
                  />
                )}
                <Link href={`/groups/${selected.group.id}`} className={`inline-flex items-center gap-1 ${LINK_PLAIN}`}>
                  <ChartPie size={16} strokeWidth={1.75} aria-hidden="true" />
                  Статистика
                </Link>
              </div>

              {selected.group.kind === "solo" ? (
                <div className="space-y-3">
                  <h2 className={SECTION_H}>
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
                    <p className="text-sm text-muted">Учасницю ще не створено</p>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <h2 className={SECTION_H}>
                    Учасниці
                  </h2>
                  {selected.members.length === 0 ? (
                    <p className="text-sm text-muted">Учасниць ще немає</p>
                  ) : (
                    <ul className={DIVIDE}>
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
                <h2 className={SECTION_H}>
                  Альбоми
                </h2>
                {selected.albums.length === 0 ? (
                  <p className="text-sm text-muted">Альбомів ще немає</p>
                ) : (
                  <ul className={DIVIDE}>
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
        </Panel>
      </div>

      <Panel title="Теги" className="space-y-3">
        <ul className={`max-w-xl ${DIVIDE}`}>
          {tags.map((t) => (
            <li key={t.id} className="py-2">
              {t.is_system ? (
                <div className="flex items-center gap-2 text-sm text-fg">
                  <span className="min-w-0 break-words">{t.name}</span>
                  <Badge>системний</Badge>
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
      </Panel>
    </div>
  );
}
