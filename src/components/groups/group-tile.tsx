import Link from "next/link";
import { CatalogImage } from "@/components/catalog-image";
import { groupHref } from "@/lib/friends/links";
import type { GroupTile as Tile } from "@/lib/groups/my-groups";
import { CARD_FORMS, plural } from "@/lib/stats/slices";

export function GroupTile({ tile, basePath }: { tile: Tile; basePath: string }) {
  return (
    <Link href={groupHref(basePath, tile.id)} className="group block space-y-2 rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900">
      <CatalogImage path={tile.image_path} alt="" sizes="(min-width:1024px) 15vw, 30vw" className="w-full !text-3xl" />
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-zinc-900 group-hover:underline">{tile.name}</p>
        <p className="flex flex-wrap items-center gap-x-2 text-xs text-zinc-500">
          <span>
            {tile.onlyShipping ? "Лише в дорозі" : `${tile.have} ${plural(tile.have, CARD_FORMS)}`}
          </span>
          {tile.kind === "solo" && (
            <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-zinc-600">Соло</span>
          )}
        </p>
      </div>
    </Link>
  );
}
