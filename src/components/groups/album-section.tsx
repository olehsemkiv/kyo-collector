import { NoAlbumTile } from "@/components/ui/no-album-tile";
import { CatalogImage } from "@/components/catalog-image";
import { Panel } from "@/components/ui/panel";
import { CollectionGrid } from "@/components/collection/collection-grid";
import { albumYearLabel } from "@/lib/catalog/album-date";
import { NO_ALBUM_LABEL } from "@/lib/catalog/display";
import type { AlbumSection as Section } from "@/lib/groups/binder";
import { CARD_FORMS, plural } from "@/lib/stats/slices";

export function AlbumSection({
  section,
  large,
  fromUsername,
  isOwner,
}: {
  section: Section;
  /** Обраний альбом: більша обкладинка. */
  large?: boolean;
  fromUsername?: string;
  isOwner?: boolean;
}) {
  const a = section.album;
  const year = a ? albumYearLabel(a) : "";
  return (
    <Panel className="space-y-4" aria-label={a ? a.title : NO_ALBUM_LABEL}>
      <div className="flex items-center gap-3">
        {!a && <NoAlbumTile size={large ? "lg" : "md"} />}
        {a && (
          <CatalogImage
            path={a.cover_path}
            alt=""
            sizes={large ? "96px" : "48px"}
            className={large ? "size-24" : "size-12"}
          />
        )}
        <div className="min-w-0">
          <h2 className="break-words text-lg font-semibold text-fg">
            {a ? a.title : NO_ALBUM_LABEL}
            {year && <span className="ml-2 text-sm font-normal text-muted">{year}</span>}
          </h2>
          <p className="text-sm text-muted">
            {section.have} {plural(section.have, CARD_FORMS)}
            {section.shipping > 0 && ` · ${section.shipping} в дорозі`}
          </p>
        </div>
      </div>
      <CollectionGrid
        aside
        items={section.cards}
        fromUsername={fromUsername}
        feature={isOwner ? "toggle" : "badge"}
      />
    </Panel>
  );
}
