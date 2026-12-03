import { groupHref, groupStatsHref, groupsBaseHref } from "@/lib/friends/links";
import { CARD_FORMS, plural } from "@/lib/stats/slices";
import { sortFriends, type FriendRow } from "@/lib/friends/list";

export type SwitcherOption = { id: string; label: string; count: number; href: string; active: boolean; countAria: string; name: string; avatarUrl: string | null };

/** Перемикач людей: «Ви» першим, далі за ім'ям. Таб зберігається, фільтри скидаються. */
export function buildPeopleSwitcher(opts: {
  friends: FriendRow[];
  meId: string;
  activeId: string;
  count: (friendId: string) => number;
  href: (basePath: string) => string;
}): SwitcherOption[] {
  return sortFriends(opts.friends, opts.meId).map((f) => ({
    id: f.id,
    label: f.isMe ? "Ви" : f.display_name,
    count: opts.count(f.id),
    countAria: `${opts.count(f.id)} ${plural(opts.count(f.id), CARD_FORMS)}`,
    href: opts.href(groupsBaseHref(f.isMe ? null : f.username)),
    active: f.id === opts.activeId,
    name: f.display_name,
    avatarUrl: f.avatar_url,
  }));
}

export const groupTabHref = (tab: "cards" | "stats", groupId: string) => (basePath: string) =>
  tab === "cards" ? groupHref(basePath, groupId) : groupStatsHref(basePath, groupId);
