import { CatalogImage } from "@/components/catalog-image";
import { CollectionGrid } from "@/components/collection/collection-grid";
import { albumYearLabel } from "@/lib/catalog/album-date";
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
    <section className="space-y-3" aria-label={a ? a.title : "Без альбому"}>
      <div className="flex items-center gap-3">
        {a && (
          <CatalogImage
            path={a.cover_path}
            alt=""
            sizes={large ? "96px" : "48px"}
            className={large ? "size-24" : "size-12"}
          />
        )}
        <div className="min-w-0">
          <h2 className="break-words text-lg font-semibold text-zinc-900">
            {a ? a.title : "Без альбому"}
            {year && <span className="ml-2 text-sm font-normal text-zinc-500">{year}</span>}
          </h2>
          <p className="text-sm text-zinc-600">
            {section.have} {plural(section.have, CARD_FORMS)}
            {section.shipping > 0 && ` · ${section.shipping} в дорозі`}
          </p>
        </div>
      </div>
      <CollectionGrid
        items={section.cards}
        fromUsername={fromUsername}
        feature={isOwner ? "toggle" : "badge"}
        className="grid-cols-2 sm:grid-cols-3 xl:grid-cols-4"
      />
    </section>
  );
}
