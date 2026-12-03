import "server-only";
import { resolveViewOwner, type ViewOwner } from "@/lib/auth/view-owner";
import { groupsBaseHref } from "@/lib/friends/links";

export type GroupsOwner = ViewOwner;

/**
 * Чиї гурти показуємо. `me` — власні (`/groups…`); `user` — за сегментом `/u/<username>/…`
 * (свій username дає власний вигляд без редиректу). Невідомий username -> 404.
 */
export function resolveGroupsOwner(
  target: { kind: "me" } | { kind: "user"; segment: string },
): Promise<GroupsOwner> {
  return resolveViewOwner(target, groupsBaseHref);
}
