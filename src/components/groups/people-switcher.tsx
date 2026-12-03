import { Avatar } from "@/components/avatar";
import { PillTabs } from "@/components/ui/pill-tabs";

export type PersonOption = {
  id: string;
  label: string;
  count: number;
  /** Замість числа (напр. «7/10»). */
  countLabel?: string;
  /** Повна назва лічильника для скрінрідера («13 карток», «7 з 10»). */
  countAria?: string;
  href: string;
  active: boolean;
  /** Для аватара: ім'я (ініціали) й фото. */
  name?: string;
  avatarUrl?: string | null;
};

/** Перемикач «Ви · N / Друг · M» (посилання, без JS). */
export function PeopleSwitcher({ options, label }: { options: PersonOption[]; label: string }) {
  if (options.length < 2) return null;
  return (
    <PillTabs
      aria-label={label}
      items={options.map((o) => ({
        href: o.href,
        label: o.label,
        count: o.countLabel ?? o.count,
        countLabel: o.countAria,
        current: o.active,
        leading:
          o.name !== undefined ? (
            <Avatar url={o.avatarUrl ?? null} name={o.name} size={22} alt="" />
          ) : undefined,
      }))}
    />
  );
}
