import Link from "next/link";
import { Panel } from "@/components/ui/panel";
import { Avatar } from "@/components/avatar";
import { StatusBadge } from "@/components/collection/status-badge";
import { profileHref } from "@/lib/friends/links";
import type { CardHolder } from "@/lib/collection/item-queries";

/** «Є в колекції»: хто має картку (без нотаток). Власний рядок — «Ви». */
export function CardHolders({ holders, userId }: { holders: CardHolder[]; userId: string }) {
  if (holders.length === 0) return null;
  return (
    <Panel title="Є в колекції">
      <ul className="space-y-2">
        {holders.map((h) => {
          const me = h.user_id === userId;
          return (
            <li key={h.user_id} className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
              <Link
                href={profileHref(h.user.username)}
                className="inline-flex min-w-0 items-center gap-2 rounded-control text-fg underline decoration-line-strong underline-offset-4 interactive hover:decoration-current focus-visible:focus-ring"
              >
                <Avatar url={h.user.avatar_url} name={h.user.display_name} size={24} alt="" />
                <span className="truncate">{me ? "Ви" : h.user.display_name}</span>
              </Link>
              <StatusBadge status={h.status} always />
              {h.status !== "wishlist" && h.quantity > 1 && (
                <span className="text-muted tabular-nums">×{h.quantity}</span>
              )}
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
