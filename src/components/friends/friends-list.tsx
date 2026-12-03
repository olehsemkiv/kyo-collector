import { Avatar } from "@/components/avatar";
import type { Friend } from "@/lib/friends/list";
import { countsLabel } from "@/lib/stats/slices";
import { FriendLink } from "./friend-link";

export function FriendsList({ friends, error }: { friends: Friend[]; error: boolean }) {
  if (error) {
    return <p className="px-2 py-1 text-sm text-muted">Не вдалося завантажити список</p>;
  }
  return (
    <>
      <ul className="space-y-1">
        {friends.map((f) => (
          <li key={f.id}>
            <FriendLink friend={f}>
              <Avatar url={f.avatar_url} name={f.display_name} size={32} alt="" />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="truncate text-sm text-fg">{f.display_name}</span>
                  {f.isMe && (
                    <>
                      <span
                        aria-hidden="true"
                        className="shrink-0 rounded-full bg-surface-2 px-1.5 text-xs text-muted"
                      >
                        Ви
                      </span>
                      <span className="sr-only">(це ви)</span>
                    </>
                  )}
                </span>
                <span className="block text-xs text-muted">
                  <span className="sr-only">, </span>
                  {countsLabel(f)}
                </span>
              </span>
            </FriendLink>
          </li>
        ))}
      </ul>
      {friends.length === 0 && (
        <p className="mt-2 px-2 text-xs text-muted">Друзі з’являться тут після першого входу</p>
      )}
    </>
  );
}
