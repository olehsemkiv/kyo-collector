import { PillTabs } from "@/components/ui/pill-tabs";
import { statsHref } from "@/lib/stats/params";
import { CARD_FORMS, plural, type GroupTotal } from "@/lib/stats/slices";

const cardsLabel = (n: number) => `${n} ${plural(n, CARD_FORMS)}`;

export function GroupSwitcher({
  basePath,
  groups,
  activeGroupId,
  totalCards,
}: {
  basePath: string;
  groups: GroupTotal[];
  activeGroupId: string | null;
  totalCards: number;
}) {
  if (groups.length < 2) return null;
  const activeName = groups.find((g) => g.id === activeGroupId)?.name ?? "Усі групи";
  return (
    <div>
      <p aria-live="polite" className="sr-only">
        Показано: {activeName}
      </p>
      <PillTabs
        aria-label="Група для діаграми"
        scroll={false}
        items={[
          {
            href: statsHref(basePath, null),
            label: "Усі групи",
            count: totalCards,
            countLabel: cardsLabel(totalCards),
            current: activeGroupId === null,
          },
          ...groups.map((g) => ({
            href: statsHref(basePath, g.id),
            label: g.name,
            count: g.cards,
            countLabel: cardsLabel(g.cards),
            title: g.name,
            current: g.id === activeGroupId,
          })),
        ]}
      />
    </div>
  );
}
