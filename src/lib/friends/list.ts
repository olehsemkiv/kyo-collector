import { parseUsernameSegment } from "./params";

export type FriendRow = {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  cards: number;
  copies: number;
};

export type Friend = FriendRow & { isMe: boolean };

/**
 * Ви першим (`isMe` — для перемикачів «Ви / друзі»), решта за ім'ям (uk), далі за username.
 * Не мутує вхід.
 */
export function sortFriends(rows: FriendRow[], meId: string): Friend[] {
  return rows
    .map((r) => ({ ...r, isMe: r.id === meId }))
    .sort((a, b) => {
      if (a.isMe !== b.isMe) return a.isMe ? -1 : 1;
      return (
        a.display_name.localeCompare(b.display_name, "uk", { sensitivity: "base" }) ||
        a.username.localeCompare(b.username)
      );
    });
}

/** `/u/<seg>` або `/u/<seg>/…` -> username, інакше null. */
export function activeUsernameFromPath(pathname: string): string | null {
  const m = /^\/u\/([^/]+)(?:\/|$)/.exec(pathname);
  return m ? parseUsernameSegment(m[1]) : null;
}

/**
 * username друга, чий профіль відкритий (`/u/<x>[/…]`), лише якщо він серед `usernames`
 * (список друзів без мене). Інакше null.
 */
export function activeFriendUsername(pathname: string, usernames: readonly string[]): string | null {
  const u = activeUsernameFromPath(pathname);
  return u !== null && usernames.includes(u) ? u : null;
}
