export function profileHref(username: string): string {
  return `/u/${username}`;
}

export function friendCollectionHref(username: string): string {
  return `/u/${username}/collection`;
}

/** Сторінка статистики групи; `username = null` — власна (поточного користувача). */
export function groupStatsHref(groupId: string, username: string | null): string {
  return username ? `/groups/${groupId}?user=${username}` : `/groups/${groupId}`;
}

/** Базовий шлях колекції: `/cards` для власника, інакше колекція друга. */
export function collectionHrefFor(isOwner: boolean, username: string): string {
  return isOwner ? "/cards" : friendCollectionHref(username);
}
