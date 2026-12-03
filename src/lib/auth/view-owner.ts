import "server-only";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/dal";
import { parseUsernameSegment } from "@/lib/friends/params";
import { getProfileByUsername } from "@/lib/profile/queries";
import type { Profile } from "@/lib/types/profile";

export type ViewOwner = {
  userId: string;
  owner: Profile;
  isOwner: boolean;
  /** Напр. `/groups` або `/u/<username>/groups`. */
  basePath: string;
};

/**
 * Чий вигляд показуємо. `me` — власний; `user` — за сегментом `/u/<username>/…`
 * (свій username дає власний вигляд без редиректу). Невідомий username -> 404.
 * `baseHref(null)` — шлях для себе, `baseHref(username)` — для друга.
 */
export async function resolveViewOwner(
  target: { kind: "me" } | { kind: "user"; segment: string },
  baseHref: (username: string | null) => string,
): Promise<ViewOwner> {
  const user = await requireUser(); // усередині await connection()
  if (target.kind === "me") {
    return { userId: user.id, owner: user.profile, isOwner: true, basePath: baseHref(null) };
  }
  const username = parseUsernameSegment(target.segment);
  if (!username) notFound();
  const owner = await getProfileByUsername(username);
  if (!owner) notFound();
  return {
    userId: user.id,
    owner,
    isOwner: owner.id === user.id,
    basePath: baseHref(owner.username),
  };
}
