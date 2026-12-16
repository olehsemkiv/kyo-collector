export function profileHref(username: string): string {
  return `/u/${username}`;
}

export function friendCollectionHref(username: string): string {
  return `/u/${username}/collection`;
}

/** Сторінка картки; для колекції друга додає `?from=<username>` («← До колекції …»). */
export function cardHref(cardId: string, fromUsername?: string | null): string {
  return fromUsername
    ? `/cards/${cardId}?from=${encodeURIComponent(fromUsername)}`
    : `/cards/${cardId}`;
}

/** Базовий шлях гуртів: `/groups` для себе, інакше `/u/<username>/groups`. */
export function groupsBaseHref(username: string | null): string {
  return username ? `/u/${encodeURIComponent(username)}/groups` : "/groups";
}

/** Сторінка гурту (картки за альбомами). Порожні фільтри не пишемо, порядок стабільний. */
export function groupHref(
  basePath: string,
  groupId: string,
  opts: { memberId?: string | null; albumId?: string | null; tagIds?: readonly string[] } = {},
): string {
  const sp = new URLSearchParams();
  if (opts.memberId) sp.set("member", opts.memberId);
  if (opts.albumId) sp.set("album", opts.albumId);
  for (const t of [...(opts.tagIds ?? [])].sort()) sp.append("tag", t);
  const qs = sp.toString();
  return `${basePath}/${groupId}${qs ? `?${qs}` : ""}`;
}

/** Статистика гурту. */
export function groupStatsHref(basePath: string, groupId: string): string {
  return `${basePath}/${groupId}/stats`;
}

/** Базовий шлях колекції: `/cards` для власника, інакше колекція друга. */
export function collectionHrefFor(isOwner: boolean, username: string): string {
  return isOwner ? "/cards" : friendCollectionHref(username);
}
