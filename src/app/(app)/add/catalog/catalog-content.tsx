import Link from "next/link";
import { MousePointerClick, SearchX } from "lucide-react";
import { requireUser } from "@/lib/auth/dal";
import { isUuid } from "@/lib/catalog/validation";
import {
  getGroupWithChildren,
  listAllAlbums,
  listAllMembers,
  listGroups,
} from "@/lib/catalog/queries";
import { CatalogImage } from "@/components/catalog-image";
import { albumYearLabel } from "@/lib/catalog/album-date";
import { groupImagePath } from "@/lib/groups/group-image";
import { chartColorFromCover } from "@/lib/stats/cover-colors";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Panel } from "@/components/ui/panel";
import { AddTile } from "./add-tile";
import { CatalogTile } from "./catalog-tile";
import { NewGroupButton } from "./new-group-dialog";
import { GroupHeaderPanel } from "./group-header-panel";
import type { DialogPhoto } from "./item-edit-dialog";

const SECTION_H = "text-base font-semibold text-fg";
const MEMBER_GRID = "grid grid-cols-[repeat(auto-fill,minmax(6rem,1fr))] gap-2";
const ALBUM_GRID = "grid grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] gap-2";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

export async function CatalogContent({ searchParams }: { searchParams: SearchParams }) {
  const user = await requireUser();
  const params = await searchParams;
  const raw = Array.isArray(params.group) ? params.group[0] : params.group;
  const groupId = raw && isUuid(raw) ? raw : null;

  const [groups, selected, allMembers, allAlbums] = await Promise.all([
    listGroups(),
    groupId ? getGroupWithChildren(groupId) : Promise.resolve(null),
    listAllMembers(),
    listAllAlbums(),
  ]);

  return (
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
                    <span className="flex items-center gap-2.5">
                      <CatalogImage
                        path={groupImagePath(g, allMembers, allAlbums)}
                        alt=""
                        fallbackLabel={g.name}
                        sizes="32px"
                        className="size-8"
                        fallbackTextClassName="text-xs"
                      />
                      <span className="block min-w-0 flex-1 truncate" title={g.name}>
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
          <NewGroupButton />
        </Panel>

        <Panel className="min-w-0 space-y-8">
          {!raw ? (
            <EmptyState icon={MousePointerClick} title="Оберіть гурт або виконавця" />
          ) : !selected ? (
            <EmptyState icon={SearchX} title="Гурт не знайдено" />
          ) : (
            <>
              <GroupHeaderPanel
                key={selected.group.id}
                group={{ id: selected.group.id, name: selected.group.name, kind: selected.group.kind }}
                imagePath={groupImagePath(selected.group, selected.members, selected.albums)}
                photo={groupPhoto(selected, user.id)}
                canEdit={selected.group.created_by === user.id}
                userId={user.id}
                openEditor={params.new === "1"}
              />

              {selected.group.kind === "group" && (
                <div className="space-y-3">
                  <h2 className={SECTION_H}>Учасниці</h2>
                  <ul className={MEMBER_GRID}>
                    {selected.members.map((m) => (
                      <CatalogTile
                        key={m.id}
                        kind="member"
                        item={{ id: m.id, label: m.name }}
                        imagePath={m.photo_path}
                        canEdit={m.created_by === user.id}
                        userId={user.id}
                        confirmText={`Видалити учасницю «${m.name}»?`}
                      />
                    ))}
                    <AddTile kind="member" groupId={selected.group.id} userId={user.id} label="Додати учасницю" />
                  </ul>
                  {selected.members.length === 0 && <p className="text-sm text-muted">Учасниць ще немає</p>}
                </div>
              )}

              <div className="space-y-3">
                <h2 className={SECTION_H}>Альбоми</h2>
                <ul className={ALBUM_GRID}>
                  {selected.albums.map((a) => (
                    <CatalogTile
                      key={a.id}
                      kind="album"
                      item={{ id: a.id, label: a.title, releaseDate: a.release_date }}
                      imagePath={a.cover_path}
                      caption={albumYearLabel(a) || undefined}
                      colorBar={a.cover_color ? chartColorFromCover(a.cover_color) : null}
                      canEdit={a.created_by === user.id}
                      userId={user.id}
                      confirmText={`Видалити альбом «${a.title}»?`}
                    />
                  ))}
                  <AddTile kind="album" groupId={selected.group.id} userId={user.id} label="Додати альбом" />
                </ul>
                {selected.albums.length === 0 && <p className="text-sm text-muted">Альбомів ще немає</p>}
              </div>
            </>
          )}
        </Panel>
    </div>
  );
}

/** Що можна замінити в модалці гурту: фото гурту, а в соло-виконавця — фото його єдиної учасниці. */
function groupPhoto(
  selected: NonNullable<Awaited<ReturnType<typeof getGroupWithChildren>>>,
  userId: string,
): DialogPhoto | null {
  const { group, members } = selected;
  if (group.kind === "solo") {
    const m = members[0];
    return m ? { kind: "member", id: m.id, path: m.photo_path, canUpload: m.created_by === userId } : null;
  }
  return { kind: "group", id: group.id, path: group.photo_path ?? null, canUpload: group.created_by === userId };
}
