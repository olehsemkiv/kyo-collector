import Link from "next/link";
import { statsHref } from "@/lib/stats/params";
import type { GroupTotal } from "@/lib/stats/slices";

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
  const chip = (active: boolean) =>
    `inline-flex min-h-9 max-w-full items-center truncate rounded-full px-3 py-1 text-sm ${
      active ? "bg-zinc-900 text-white" : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
    }`;
  const activeName = groups.find((g) => g.id === activeGroupId)?.name ?? "Усі групи";
  return (
    <nav aria-label="Група для діаграми">
      <p aria-live="polite" className="sr-only">
        Показано: {activeName}
      </p>
      <ul className="flex flex-wrap gap-2">
        <li className="min-w-0">
          <Link
            href={statsHref(basePath, null)}
            scroll={false}
            aria-current={activeGroupId === null ? "true" : undefined}
            className={chip(activeGroupId === null)}
          >
            Усі групи · {totalCards}
          </Link>
        </li>
        {groups.map((g) => (
          <li key={g.id} className="min-w-0">
            <Link
              href={statsHref(basePath, g.id)}
              scroll={false}
              aria-current={g.id === activeGroupId ? "true" : undefined}
              className={chip(g.id === activeGroupId)}
              title={g.name}
            >
              {g.name} · {g.cards}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
