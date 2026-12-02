import { Avatar } from "@/components/avatar";
import type { Friend } from "@/lib/friends/list";
import { countsLabel } from "@/lib/stats/slices";
import { FriendLink } from "./friend-link";

export function FriendsList({ friends, error }: { friends: Friend[]; error: boolean }) {
  if (error) {
    return <p className="text-sm text-zinc-500">Не вдалося завантажити список</p>;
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
                  <span className="truncate text-sm text-zinc-900">{f.display_name}</span>
                  {f.isMe && (
                    <>
                      <span
                        aria-hidden="true"
                        className="shrink-0 rounded-full bg-zinc-100 px-1.5 text-xs text-zinc-600"
                      >
                        Ви
                      </span>
                      <span className="sr-only">(це ви)</span>
                    </>
                  )}
                </span>
                <span className="block text-xs text-zinc-500">
                  <span className="sr-only">, </span>
                  {countsLabel(f)}
                </span>
              </span>
            </FriendLink>
          </li>
        ))}
      </ul>
      {friends.length === 1 && friends[0].isMe && (
        <p className="mt-2 px-2 text-xs text-zinc-500">Друзі з’являться тут після першого входу</p>
      )}
    </>
  );
}
