import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { StatusBadge } from "@/components/collection/status-badge";
import { profileHref } from "@/lib/friends/links";
import type { CardHolder } from "@/lib/collection/item-queries";

/** «Є в колекції»: хто має картку (без нотаток). Власний рядок — «Ви». */
export function CardHolders({ holders, userId }: { holders: CardHolder[]; userId: string }) {
  if (holders.length === 0) return null;
  return (
    <section aria-labelledby="holders-title" className="space-y-2">
      <h2 id="holders-title" className="text-sm font-semibold text-zinc-900">
        Є в колекції
      </h2>
      <ul className="space-y-2">
        {holders.map((h) => {
          const me = h.user_id === userId;
          return (
            <li key={h.user_id} className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
              <Link
                href={profileHref(h.user.username)}
                className="inline-flex min-w-0 items-center gap-2 underline"
              >
                <Avatar url={h.user.avatar_url} name={h.user.display_name} size={24} alt="" />
                <span className="truncate">{me ? "Ви" : h.user.display_name}</span>
              </Link>
              <StatusBadge status={h.status} always />
              {h.status !== "wishlist" && h.quantity > 1 && (
                <span className="text-zinc-600">×{h.quantity}</span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
