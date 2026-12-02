import { getCurrentUserIdSafe } from "@/lib/auth/dal";
import { sortFriends } from "@/lib/friends/list";
import { listFriends } from "@/lib/friends/queries";
import { FriendsDisclosure } from "./friends-disclosure";
import { FriendsList } from "./friends-list";

export async function FriendsBar() {
  const [meId, res] = await Promise.all([getCurrentUserIdSafe(), listFriends()]);
  const error = res.error || meId === null;
  const friends = sortFriends(res.items, meId ?? "");
  // Кількість інших користувачів (без вас); при помилці лічильник не показуємо.
  const others = error ? null : friends.filter((f) => !f.isMe).length;
  return (
    <FriendsDisclosure count={others}>
      <FriendsList friends={friends} error={error} />
    </FriendsDisclosure>
  );
}
