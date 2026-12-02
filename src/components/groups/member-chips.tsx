import Link from "next/link";
import { CatalogImage } from "@/components/catalog-image";
import { groupHref } from "@/lib/friends/links";
import type { MemberChip } from "@/lib/groups/binder";

export function MemberChips({
  chips,
  basePath,
  groupId,
  memberId,
  albumId,
}: {
  chips: MemberChip[];
  basePath: string;
  groupId: string;
  memberId: string | null;
  albumId: string | null;
}) {
  if (chips.length === 0) return null;
  const cls = (active: boolean) =>
    `inline-flex min-h-9 items-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 gap-2 whitespace-nowrap rounded-full px-3 py-1 text-sm ${
      active ? "bg-zinc-900 text-white" : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
    }`;
  return (
    <nav aria-label="Учасниці">
      <ul className="flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible">
        <li className="shrink-0">
          <Link
            href={groupHref(basePath, groupId, { albumId })}
            scroll={false}
            aria-current={memberId === null ? "page" : undefined}
            className={cls(memberId === null)}
          >
            Усі
          </Link>
        </li>
        {chips.map((c) => (
          <li key={c.id} className="shrink-0">
            <Link
              href={groupHref(basePath, groupId, { memberId: c.id, albumId })}
              scroll={false}
              aria-current={memberId === c.id ? "page" : undefined}
              className={cls(memberId === c.id)}
            >
              {c.photo_path && (
                <CatalogImage path={c.photo_path} alt="" sizes="24px" className="size-6 !rounded-full" />
              )}
              {c.name} · {c.have}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
