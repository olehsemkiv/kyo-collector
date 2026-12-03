import Link from "next/link";
import { CatalogImage } from "@/components/catalog-image";
import { groupHref } from "@/lib/friends/links";
import type { GroupTile as Tile } from "@/lib/groups/my-groups";
import { CARD_TILE_SIZES } from "@/components/ui/card-grid";
import { Badge } from "@/components/ui/badge";
import { CARD_FORMS, plural } from "@/lib/stats/slices";

export function GroupTile({ tile, basePath }: { tile: Tile; basePath: string }) {
  return (
    <Link
      href={groupHref(basePath, tile.id)}
      className="group block space-y-2 rounded-tile border border-line bg-surface p-2 lift focus-visible:focus-ring"
    >
      <CatalogImage path={tile.image_path} alt="" sizes={CARD_TILE_SIZES} className="w-full !text-3xl" />
      <div className="min-w-0 px-0.5 pb-0.5">
        <p title={tile.name} className="truncate text-[13px] font-semibold text-fg">
          {tile.name}
        </p>
        <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
          <span>
            {tile.onlyShipping ? "Лише в дорозі" : `${tile.have} ${plural(tile.have, CARD_FORMS)}`}
          </span>
          {tile.kind === "solo" && (
            <Badge>Соло</Badge>
          )}
        </p>
      </div>
    </Link>
  );
}
