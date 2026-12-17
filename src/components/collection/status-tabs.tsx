import { buildCollectionHref, type CollectionFilters } from "@/lib/collection/params";
import { STATUS_TABS } from "@/lib/collection/status";
import { PillTabs } from "@/components/ui/pill-tabs";

/** Таби статусу над сіткою колекції (посилання; зміна табу скидає сторінку). */
export function StatusTabs({
  basePath,
  filters,
}: {
  basePath: string;
  filters: CollectionFilters;
}) {
  return (
    <PillTabs
      aria-label="Статус карток"
      items={STATUS_TABS.map((t) => ({
        href: buildCollectionHref(basePath, filters, { status: t.value }),
        label: t.label,
        title: t.value === "owned" ? "Картки, що вже у вас на руках" : undefined,
        current: filters.status === t.value,
        tone: t.value === "owned" ? "have" : t.value,
        dot: true,
      }))}
    />
  );
}
