import { Avatar } from "@/components/avatar";
import type { FriendRow } from "@/lib/friends/list";
import { countsLabel } from "@/lib/stats/slices";
import { FriendLink } from "./friend-link";

export function FriendsList({ friends }: { friends: FriendRow[] }) {
  return (
    <ul className="space-y-1">
      {friends.map((f) => (
        <li key={f.id}>
          <FriendLink friend={f}>
            <Avatar url={f.avatar_url} name={f.display_name} size={32} alt="" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm text-fg">{f.display_name}</span>
              <span className="block text-xs text-muted">
                <span className="sr-only">, </span>
                {countsLabel(f)}
              </span>
            </span>
          </FriendLink>
        </li>
      ))}
    </ul>
  );
}
