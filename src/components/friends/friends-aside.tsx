import { getCurrentUserIdSafe } from "@/lib/auth/dal";
import { sortFriends } from "@/lib/friends/list";
import { listFriends } from "@/lib/friends/queries";
import { FriendsList } from "./friends-list";

export async function FriendsAside() {
  const [meId, res] = await Promise.all([getCurrentUserIdSafe(), listFriends()]);
  const error = res.error || meId === null;
  return (
    <nav aria-labelledby="friends-heading">
      <h2 id="friends-heading" className="mb-2 px-2 text-sm font-semibold text-zinc-900">
        Друзі
      </h2>
      <FriendsList friends={sortFriends(res.items, meId ?? "")} error={error} />
    </nav>
  );
}
