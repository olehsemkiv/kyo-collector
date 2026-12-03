import Link from "next/link";

export type PersonOption = {
  id: string;
  label: string;
  count: number;
  /** Замість числа (напр. «7/10»). */
  countLabel?: string;
  href: string;
  active: boolean;
};

/** Перемикач «Ви · N / Друг · M» (посилання, без JS). */
export function PeopleSwitcher({ options, label }: { options: PersonOption[]; label: string }) {
  if (options.length < 2) return null;
  return (
    <nav aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <Link
          key={o.id}
          href={o.href}
          aria-current={o.active ? "page" : undefined}
          className={`rounded-full border px-3 py-1 text-sm ${
            o.active
              ? "border-zinc-900 bg-zinc-900 text-white"
              : "border-zinc-300 text-zinc-700 hover:bg-zinc-100"
          }`}
        >
          {o.label} · {o.countLabel ?? o.count}
        </Link>
      ))}
    </nav>
  );
}
