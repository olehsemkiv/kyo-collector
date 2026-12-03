import { CatalogImage } from "@/components/catalog-image";
import { albumYearLabel } from "@/lib/catalog/album-date";
import { showsMemberLine, type SectionView, type TemplateShow } from "@/lib/templates/progress";
import { TemplateCardTile } from "./template-card-tile";

export function TemplateSection({
  view,
  show,
  fromUsername,
}: {
  view: SectionView;
  show: TemplateShow;
  fromUsername?: string;
}) {
  const { section, cards, progress: p, complete } = view;
  const album = section.album;
  const year = album ? albumYearLabel(album) : "";

  // «Бракує»: розділ без пропущених карток згортається в один рядок.
  if (show === "missing" && p.total > 0 && cards.length === 0) {
    return (
      <section className="rounded-lg border border-zinc-200 bg-white px-4 py-3">
        <h2 className="text-sm font-medium text-zinc-700">
          {section.title} —{" "}
          {complete ? "усе зібрано ✓" : `усе є або в дорозі (${p.have} / ${p.total})`}
        </h2>
      </section>
    );
  }

  const member = showsMemberLine(cards);
  return (
    <section className="space-y-3 rounded-lg border border-zinc-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          {album && (
            <CatalogImage path={album.cover_path} alt={album.title} sizes="32px" className="size-8" />
          )}
          <h2 className="min-w-0 break-words text-base font-semibold text-zinc-900">
            {section.title}
            {year && <span className="ml-2 text-sm font-normal text-zinc-500">{year}</span>}
          </h2>
        </div>
        {p.total > 0 && (
          <p className="text-sm text-zinc-700">
            <span className="font-medium">
              {p.have} / {p.total}
            </span>
            {p.shipping > 0 && <span className="ml-2 text-xs text-zinc-500">+{p.shipping} в дорозі</span>}
          </p>
        )}
      </div>
      {cards.length === 0 ? (
        <p className="text-sm text-zinc-500">У розділі немає карток</p>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-3">
          {cards.map((c) => (
            <li key={c.card_id} className="min-w-0">
              <TemplateCardTile item={c} fromUsername={fromUsername} showMember={member} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
