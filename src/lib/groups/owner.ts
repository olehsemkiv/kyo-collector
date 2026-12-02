import "server-only";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/dal";
import { groupsBaseHref } from "@/lib/friends/links";
import { parseUsernameSegment } from "@/lib/friends/params";
import { getProfileByUsername } from "@/lib/profile/queries";
import type { Profile } from "@/lib/types/profile";

export type GroupsOwner = {
  userId: string;
  owner: Profile;
  isOwner: boolean;
  /** `/groups` або `/u/<username>/groups`. */
  basePath: string;
};

/**
 * Чиї гурти показуємо. `me` — власні (`/groups…`); `user` — за сегментом `/u/<username>/…`
 * (свій username дає власний вигляд без редиректу). Невідомий username -> 404.
 */
export async function resolveGroupsOwner(
  target: { kind: "me" } | { kind: "user"; segment: string },
): Promise<GroupsOwner> {
  const user = await requireUser(); // усередині await connection()
  if (target.kind === "me") {
    return { userId: user.id, owner: user.profile, isOwner: true, basePath: groupsBaseHref(null) };
  }
  const username = parseUsernameSegment(target.segment);
  if (!username) notFound();
  const owner = await getProfileByUsername(username);
  if (!owner) notFound();
  return {
    userId: user.id,
    owner,
    isOwner: owner.id === user.id,
    basePath: groupsBaseHref(owner.username),
  };
}
